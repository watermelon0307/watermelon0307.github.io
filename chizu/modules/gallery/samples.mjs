import { store } from '../../core/store.mjs';
import { samplePhotos } from '../album/samples.mjs';
import { collectionSamples } from '../collection/samples.mjs';
import { hang, sourceOf } from './data.mjs';

export async function gallerySamples(ctx) {
  const pics = await samplePhotos(ctx); collectionSamples(ctx); const only = (s) => s && { ...s, list: s.list.filter((x) => store.peek(x.id)?.sample) }, put = (id, o) => { const s = only(sourceOf(id)); if (s?.list.length > 1) hang({ ...s, ...o.src }, o, { create: ctx.create }); };
  put('shelf:movie', { title: '關燈以後' }); put('shelf:book', { title: '床頭那一排' }); if (Object.keys(pics).length) put('photos:', { title: '走過的地方', venue: 'white', src: { sub: '從札幌到台南' } });
}
