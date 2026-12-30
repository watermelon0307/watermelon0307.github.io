import {match} from './match.mjs';

self.onmessage=({data})=>self.postMessage(match(data.a,data.b,data.options));
