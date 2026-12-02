import {cityActions} from '../../dist/game/city-exploration.js';

export function safeTraceId(state) {
  const cover = state.place + '-trace-cover';
  return cityActions(state).some(action => action.id === cover && !action.blocked)
    ? cover : state.place + '-trace';
}
