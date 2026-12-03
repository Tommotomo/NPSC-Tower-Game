/** Shared local Tabler outline glyphs. Geometry: 24 × 24; optical stroke: design tokens. */
/*!
 * Tabler Icons, Copyright (c) 2020-2026 Paweł Kuna, MIT License.
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
const paths = {
  "calendar": "<rect x='4' y='5' width='16' height='16' rx='2'/><path d='M16 3v4M8 3v4M4 11h16M8 15h2M14 15h2M8 18h2'/>",
  "compass": "<path d='M8 16l2 -6l6 -2l-2 6l-6 2'/><path d='M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0'/><path d='M12 3l0 2'/><path d='M12 19l0 2'/><path d='M3 12l2 0'/><path d='M19 12l2 0'/>",
  "bulb": "<path d='M3 12h1m8 -9v1m8 8h1m-15.4 -6.4l.7 .7m12.1 -.7l-.7 .7'/><path d='M9 16a5 5 0 1 1 6 0a3.5 3.5 0 0 0 -1 3a2 2 0 0 1 -4 0a3.5 3.5 0 0 0 -1 -3'/><path d='M9.7 17l4.6 0'/>",
  "blockquote": "<path d='M6 15h4V9H5v5a4 4 0 0 1-2 4m13-3h4V9h-5v5a4 4 0 0 1-2 4'/>",
  "code": "<path d='m7 8-4 4 4 4m10-8 4 4-4 4m-4-12-2 16'/>",
  "align-center": "<path d='M4 6h16M7 10h10M4 14h16M7 18h10'/>",
  "align-right": "<path d='M4 6h16M10 10h10M4 14h16M10 18h10'/>",
  "stack": "<path d=\"m3 7 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 17l9 5 9-5\"/>",
  "room": "<path d=\"M4 20h16M6 20V4h12v16m-4-9h1\"/>",
  "queue": "<path d=\"M3 6h18M3 12h12M3 18h8m7-6 4 3-4 3z\"/>",
  "repeat": "<path d=\"M18 4l3 3-3 3M3 12v-1a4 4 0 0 1 4-4h14M6 20l-3-3 3-3m15-2v1a4 4 0 0 1-4 4H3\"/>",
  "mute": "<path d=\"M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6\"/>",
  "vol": "<path d=\"M3 9h4l5-4v14l-5-4H3zM15 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12\"/>",
  "pause": "<path d=\"M7 5h3v14H7zm7 0h3v14h-3z\" fill=\"currentColor\"/>",
  "play": "<path d=\"m7 4 12 8-12 8z\" fill=\"currentColor\"/>",
  "next": "<path d=\"M18 5v14M6 5l10 7-10 7z\" fill=\"currentColor\"/>",
  "prev": "<path d=\"M6 5v14m12-14L8 12l10 7z\" fill=\"currentColor\"/>",
  "pin": "<path d=\"M12 17v5M5 17h14M6 17v-3l2-2V6L7 5V3h10v2l-1 1v6l2 2v3\"/>",
  "command": "<path d=\"M9 7v10a2 2 0 1 1 -2 -2h10a2 2 0 1 1 -2 2v-10a2 2 0 1 1 2 2h-10a2 2 0 1 1 2 -2\"/>",
  "prompt": "<path d=\"M5 7l5 5l-5 5\"/><path d=\"M13 17l6 0\"/>",
  "location-filled": "<path fill=\"currentColor\" stroke=\"none\" d=\"M20.891 2.006l.106 -.006l.13 .008l.09 .016l.123 .035l.107 .046l.1 .057l.09 .067l.082 .075l.052 .059l.082 .116l.052 .096c.047 .1 .077 .206 .09 .316l.005 .106c0 .075 -.008 .149 -.024 .22l-.035 .123l-6.532 18.077a1.55 1.55 0 0 1 -1.409 .903a1.547 1.547 0 0 1 -1.329 -.747l-.065 -.127l-3.352 -6.702l-6.67 -3.336a1.55 1.55 0 0 1 -.898 -1.259l-.006 -.149c0 -.56 .301 -1.072 .841 -1.37l.14 -.07l18.017 -6.506l.106 -.03l.108 -.018z\"/>",
  "book": "<path d=\"M3 19a9 9 0 0 1 9 0a9 9 0 0 1 9 0\"/><path d=\"M3 6a9 9 0 0 1 9 0a9 9 0 0 1 9 0\"/><path d=\"M3 6l0 13M12 6l0 13M21 6l0 13\"/>",
  "ghost": "<path d=\"M6 20v-10a6 6 0 0 1 12 0v10l-3 -2l-3 2l-3 -2l-3 2zM10 10h.01M14 10h.01\"/>",
  "layout-dashboard": "<rect x=\"4\" y=\"4\" width=\"6\" height=\"8\" rx=\"1\"/><rect x=\"14\" y=\"4\" width=\"6\" height=\"4\" rx=\"1\"/><rect x=\"14\" y=\"12\" width=\"6\" height=\"8\" rx=\"1\"/><rect x=\"4\" y=\"16\" width=\"6\" height=\"4\" rx=\"1\"/>",
  "music": "<path d=\"M9 18V5l12 -2v13M9 9l12 -2M6 21a3 3 0 1 0 0 -6a3 3 0 0 0 0 6M18 19a3 3 0 1 0 0 -6a3 3 0 0 0 0 6\"/>",
  "star": "<path d=\"m12 3 2.78 5.63L21 9.54l-4.5 4.39 1.06 6.2L12 17.2l-5.56 2.93 1.06-6.2L3 9.54l6.22-.91L12 3z\"/>",
  "arrow-left": "<path d=\"M5 12h14M5 12l6 6M5 12l6-6\"/>",
  "notebook": "<path d=\"M5 3h13a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM8 3v18M2 7h4M2 12h4M2 17h4M12 8h4M12 12h4\"/>",
  "brain": "<path d=\"M12 18V5M12 5a3 3 0 0 0-5.8-1A4 4 0 0 0 3 11a4 4 0 0 0 1.8 7.4A4 4 0 0 0 12 18a4 4 0 0 0 7.2.4A4 4 0 0 0 21 11a4 4 0 0 0-3.2-7A3 3 0 0 0 12 5M7 8a3 3 0 0 0 3 3M17 8a3 3 0 0 1-3 3M7 15a3 3 0 0 1 3 3M17 15a3 3 0 0 0-3 3\"/>",
  "bookmarks": "<path d=\"M9 5V3h11v15l-4-3M4 7h11v15l-5.5-3L4 22z\"/>",
  "bookmark-minus": "<path d=\"M18 7v14l-6-4-6 4V5a2 2 0 0 1 2-2h5M16 3h6\"/>",
  "alert-circle": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 8v4M12 16h.01\"/>",
  "info-circle": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 9h.01\"/><path d=\"M11 12h1v4h1\"/>",
  "dots": "<circle cx=\"5\" cy=\"12\" r=\"1\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/>",
  "dots-vertical": "<circle cx=\"12\" cy=\"5\" r=\"1\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"12\" cy=\"19\" r=\"1\"/>",
  "layout-inside": "<rect x=\"4\" y=\"4\" width=\"16\" height=\"16\" rx=\"2\"/><path d=\"M7 14h10M7 17h7\"/>",
  "layout-outside": "<rect x=\"4\" y=\"3\" width=\"16\" height=\"11\" rx=\"2\"/><path d=\"M5 18h14M5 21h10\"/>",
  "git-branch": "<circle cx=\"6\" cy=\"6\" r=\"3\"/><circle cx=\"18\" cy=\"6\" r=\"3\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><path d=\"M6 9v6M18 9a6 6 0 0 1-6 6H6\"/>",
  "notes": "<rect x=\"5\" y=\"3\" width=\"14\" height=\"18\" rx=\"2\"/><path d=\"M9 7h6M9 11h6M9 15h4\"/>",
  "settings": "<path d=\"M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065\" /> <path d=\"M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0\" />",
  "palette": "<path d=\"M12 21a9 9 0 0 1 0 -18c4.97 0 9 3.582 9 8c0 1.06 -.474 2.078 -1.318 2.828c-.844 .75 -1.989 1.172 -3.182 1.172h-2.5a2 2 0 0 0 -1 3.75a1.3 1.3 0 0 1 -1 2.25\" /> <path d=\"M7.5 10.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" /> <path d=\"M11.5 7.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" /> <path d=\"M15.5 10.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" />",
  "typography": "<path d=\"M4 20l3 0\" /> <path d=\"M14 20l7 0\" /> <path d=\"M6.9 15l6.9 0\" /> <path d=\"M10.2 6.3l5.8 13.7\" /> <path d=\"M5 20l6 -16l2 0l7 16\" />",
  "device-desktop": "<path d=\"M3 5a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v10a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-10\" /> <path d=\"M7 20h10\" /> <path d=\"M9 16v4\" /> <path d=\"M15 16v4\" />",
  "x": "<path d=\"M18 6l-12 12\" /> <path d=\"M6 6l12 12\" />",
  "arrow-back-up": "<path d=\"M9 14l-4 -4l4 -4\" /> <path d=\"M5 10h11a4 4 0 1 1 0 8h-1\" />",
  "send-2": "<path d=\"M4.698 4.034l16.302 7.966l-16.302 7.966a.503 .503 0 0 1 -.546 -.124a.555 .555 0 0 1 -.12 -.568l2.468 -7.274l-2.468 -7.274a.555 .555 0 0 1 .12 -.568a.503 .503 0 0 1 .546 -.124\" /> <path d=\"M6.5 12h14.5\" />",
  "refresh": "<path d=\"M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4\" /> <path d=\"M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4\" />",
  "chevron-left": "<path d=\"M15 6l-6 6l6 6\" />",
  "grip-vertical": "<path d=\"M9 5h.01M9 9.5h.01M9 14h.01M9 18.5h.01M15 5h.01M15 9.5h.01M15 14h.01M15 18.5h.01\" />",
  "sun": "<path d=\"M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0\" /> <path d=\"M3 12h1m8 -9v1m8 8h1m-9 8v1m-6.4 -15.4l.7 .7m12.1 -.7l-.7 .7m0 11.4l.7 .7m-12.1 -.7l-.7 .7\" />",
  "moon": "<path d=\"M12 3c.132 0 .263 0 .393 0a7.5 7.5 0 0 0 7.92 12.446a9 9 0 1 1 -8.313 -12.454l0 .008\" />",
  "align-left": "<path d=\"M4 6l16 0\" /> <path d=\"M4 12l10 0\" /> <path d=\"M4 18l14 0\" />",
  "align-justified": "<path d=\"M4 6l16 0\" /> <path d=\"M4 12l16 0\" /> <path d=\"M4 18l12 0\" />",
  "check": "<path d=\"M5 12l5 5l10 -10\" />",
  "movie": "<path d=\"M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z\" /> <path d=\"M8 4l0 16\" /> <path d=\"M16 4l0 16\" /> <path d=\"M4 8l4 0\" /> <path d=\"M4 16l4 0\" /> <path d=\"M4 12l16 0\" /> <path d=\"M16 8l4 0\" /> <path d=\"M16 16l4 0\" />",
  "users": "<path d=\"M9 7m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0\" /> <path d=\"M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2\" /> <path d=\"M16 3.13a4 4 0 0 1 0 7.75\" /> <path d=\"M21 21v-2a4 4 0 0 0 -3 -3.85\" />",
  "list-details": "<path d=\"M13 5h8\" /> <path d=\"M13 9h5\" /> <path d=\"M13 15h8\" /> <path d=\"M13 19h5\" /> <path d=\"M3 4m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z\" /> <path d=\"M3 14m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z\" />",
  "chevron-down": "<path d=\"M6 9l6 6l6 -6\" />",
  "bookmark": "<path d=\"M18 7v14l-6 -4l-6 4v-14a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4z\" />",
  "coins": "<path d=\"M9 14c0 1.657 2.686 3 6 3s6 -1.343 6 -3s-2.686 -3 -6 -3s-6 1.343 -6 3\"/><path d=\"M9 14v4c0 1.656 2.686 3 6 3s6 -1.344 6 -3v-4\"/><path d=\"M3 6c0 1.072 1.144 2.062 3 2.598s4.144 .536 6 0c1.856 -.536 3 -1.526 3 -2.598c0 -1.072 -1.144 -2.062 -3 -2.598s-4.144 -.536 -6 0c-1.856 .536 -3 1.526 -3 2.598\"/><path d=\"M3 6v10c0 .888 .772 1.45 2 2\"/><path d=\"M3 11c0 .888 .772 1.45 2 2\"/>",
  "users-plus": "<circle cx=\"9\" cy=\"7\" r=\"4\"/><path d=\"M3 21v-2a6 6 0 0 1 12 0v2M16 3a4 4 0 0 1 0 8M20 14v6M17 17h6\"/>",
  "plus": "<path d=\"M12 5v14M5 12h14\"/>",
  "minus": "<path d=\"M5 12h14\"/>",
  "menu": "<path d=\"M4 6h16M4 12h16M4 18h16\"/>",
  "panel-left": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M9 4v16\"/>",
  "panel-right": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M15 4v16\"/>",
  "trash": "<path d=\"M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3\"/>",
  "edit": "<path d=\"M13 6l5 5M5 19l4-.5L19 8.5a2.8 2.8 0 0 0-4-4L5 14.5 4.5 19z\"/>",
  "upload": "<path d=\"M12 16V4M7 9l5-5 5 5M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2\"/>",
  "download": "<path d=\"M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2M7 11l5 5 5-5M12 4v12\"/>",
  "chat": "<path d=\"M4 5h16v11H8l-4 4z\"/><path d=\"M8 9h8M8 12h5\"/>",
  "key": "<circle cx=\"8\" cy=\"15\" r=\"4\"/><path d=\"M11 12l8-8 2 2-2 2 1 1-2 2-1-1-2 2\"/>",
  "copy": "<rect x=\"8\" y=\"7\" width=\"11\" height=\"13\" rx=\"2\"/><path d=\"M16 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h3\"/>",
  "stop": "<rect x=\"6\" y=\"6\" width=\"12\" height=\"12\" rx=\"2\" fill=\"currentColor\" stroke=\"none\"/>",
  "receipt": "<path d=\"M4 3h16v18l-2-1.5L16 21l-2-1.5L12 21l-2-1.5L8 21l-2-1.5L4 21V3z\"/><path d=\"M8 8h8M8 12h8M8 16h3\"/>",
  "search": "<circle cx=\"10\" cy=\"10\" r=\"6\"/><path d=\"m15 15 5 5\"/>",
  "chevron-right": "<path d=\"m9 6 6 6-6 6\"/>",
  "arrow-up-right": "<path d=\"M7 17 17 7M7 7h10v10\"/>",
  "adjustments": "<path d=\"M4 7h9M17 7h3M4 17h3M11 17h9M13 4v6M7 14v6\"/>",
  "file-description": "<path d=\"M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6zM14 3v6h6M8 13h8M8 17h6\"/>",
  "photo-plus": "<path d=\"M4 4h10M4 4v16h16V10M4 16l5-5 5 5 3-3 3 3M17 4h6M20 1v6M8 7h.01\"/>",
  "flame": "<path d=\"M12 12c2 -2.96 0 -7 -1 -8c0 3.038 -1.773 4.741 -3 6c-1.226 1.26 -2 3.24 -2 5a6 6 0 1 0 12 0c0 -1.532 -1.056 -3.94 -2 -5c-1.786 3 -2.791 3 -4 2z\"/>",
  "cloud": "<path d=\"M6.657 18c-2.572 0 -4.657 -2.007 -4.657 -4.483c0 -2.475 2.085 -4.482 4.657 -4.482c.393 -1.762 1.794 -3.2 3.675 -3.773c1.88 -.572 3.956 -.193 5.444 1c1.488 1.19 2.162 3.007 1.77 4.769h.99c1.913 0 3.464 1.56 3.464 3.486c0 1.927 -1.551 3.487 -3.465 3.487h-11.878\"/>",
  "cloud-rain": "<path d=\"M7 18a4.6 4.4 0 0 1 0 -9a5 4.5 0 0 1 11 2h1a3.5 3.5 0 0 1 0 7\"/><path d=\"M11 13v2m0 3v2m4 -5v2m0 3v2\"/>",
  "mist": "<path d=\"M5 5h3m4 0h9M3 10h11m4 0h1M5 15h5m4 0h7M3 20h9m4 0h3\"/>",
  "wind": "<path d=\"M5 8h8.5a2.5 2.5 0 1 0 -2.34 -3.24\"/><path d=\"M3 12h15.5a2.5 2.5 0 1 1 -2.34 3.24\"/><path d=\"M4 16h5.5a2.5 2.5 0 1 1 -2.34 3.24\"/>"
};
export const sceneIcons = Object.fromEntries(Object.entries(paths).map(([name,body]) => [name,
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true">'+body+'</svg>'
]));
