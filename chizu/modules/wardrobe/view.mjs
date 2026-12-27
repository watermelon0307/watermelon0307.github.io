import { html } from '../../core/lib.mjs';
import Things from '../things/view.mjs';

export default function Wardrobe({query={}}){
  return html`<${Things} query=${query} clothes/>`;
}
