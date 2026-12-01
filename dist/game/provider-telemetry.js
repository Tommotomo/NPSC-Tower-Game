const count=value=>Number.isSafeInteger(value) && value>=0 ? value : null;
const blank=()=>({input:null,output:null,total:null});
const sum=(a,b)=>a===null || b===null ? null : count(a+b);
const withOptional=(primary,...others)=>others.reduce((n,value)=>sum(n,value==null ? 0 : count(value)),count(primary));

const usageFields={
  anthropic:['input_tokens','output_tokens','cache_creation_input_tokens','cache_read_input_tokens'],
  gemini:['promptTokenCount','toolUsePromptTokenCount','candidatesTokenCount','thoughtsTokenCount','totalTokenCount'],
  openai:['prompt_tokens','completion_tokens','total_tokens'],
};

function usageCounts(provider,usage) {
  let input, output, total;
  if (provider==='anthropic') {
    // Claude excludes both cache buckets from input_tokens. Its message_delta is cumulative.
    input=withOptional(usage.input_tokens,usage.cache_creation_input_tokens,usage.cache_read_input_tokens);
    output=count(usage.output_tokens);
  } else if (provider==='gemini') {
    input=withOptional(usage.promptTokenCount,usage.toolUsePromptTokenCount);
    output=withOptional(usage.candidatesTokenCount,usage.thoughtsTokenCount);
    total=count(usage.totalTokenCount);
  } else {
    // Cache and reasoning details already form part of the OpenAI/OpenRouter totals.
    input=count(usage.prompt_tokens);
    output=count(usage.completion_tokens);
    total=count(usage.total_tokens);
  }
  return {input,output,total:total ?? sum(input,output)};
}

// Only the allowlisted generation fields and numerical usage leave the transport.
// The observer is optional. An unavailable diagnostics panel cannot interrupt a generation.
export function observeGeneration(onTelemetry,credential) {
  if (typeof onTelemetry!=='function') return null;
  let latest=null;
  const claudeInput={};
  function publish(next) {
    latest=Object.freeze({...next,usage:Object.freeze(next.usage)});
    try { onTelemetry(latest); } catch { /* Generation continues independently of the observer. */ }
  }
  return {
    get latest() { return latest; },
    sent(provider,model,body) {
      const gemini=provider==='gemini', claude=provider==='anthropic';
      publish({phase:'sent',provider,model:gemini ? model.replace(/^models\//,'') : body.model,
        system:gemini ? body.systemInstruction.parts[0].text : claude ? body.system : body.messages[0].content,
        prompt:gemini ? body.contents[0].parts[0].text : body.messages.at(-1).content,
        maxOutput:gemini ? body.generationConfig.maxOutputTokens : body.max_completion_tokens ?? body.max_tokens,
        usage:blank(),usageFinal:false});
    },
    receive(packet,{complete=false}={}) {
      if (!latest || !packet || typeof packet!=='object') return;
      const {provider}=latest;
      const reported=provider==='gemini' ? packet.modelVersion : packet.message?.model ?? packet.model;
      const responseModel=typeof reported==='string' && /^[A-Za-z0-9_./:-]{1,160}$/.test(reported) &&
        !(credential && reported.includes(credential.trim())) ? reported : latest.responseModel;
      const raw=provider==='gemini' ? packet.usageMetadata : packet.message?.usage ?? packet.usage;
      if (!raw && responseModel===latest.responseModel) return;
      const fields=(usageFields[provider] || usageFields.openai).filter(field=>count(raw?.[field])!==null);
      const counters=Object.fromEntries(fields.map(field=>[field,raw[field]]));
      if (provider==='anthropic') {
        // The final delta generally omits the already-settled input reported at message_start.
        for (const field of fields) if (field!=='output_tokens') claudeInput[field]=raw[field];
        Object.assign(counters,claudeInput);
      }
      const usage=fields.length ? usageCounts(provider,counters) : latest.usage;
      const finished=complete || packet.delta?.stop_reason || packet.candidates?.[0]?.finishReason || packet.promptFeedback?.blockReason ||
        Array.isArray(packet.choices) && (!packet.choices.length || packet.choices[0]?.finish_reason);
      const usageFinal=latest.usageFinal || Boolean(fields.length && finished);
      if (!fields.length && responseModel!==latest.responseModel) {
        latest=Object.freeze({...latest,responseModel});
        return;
      }
      if (usageFinal===latest.usageFinal && responseModel===latest.responseModel &&
          ['input','output','total'].every(key=>usage[key]===latest.usage[key])) return;
      publish({...latest,phase:'usage',usage,usageFinal,...(responseModel ? {responseModel} : {})});
    },
  };
}
