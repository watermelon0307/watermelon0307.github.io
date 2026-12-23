// 掃描的文件裡的字：一頁一段，可以複製、放進筆記、找裡面的待辦。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { Btn, Area, List, Section, sheet, toast, copyText, isPhone } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { toNote } from '../capture/send.mjs';
import { findTodos, Found } from '../capture/read.mjs';
import { doneFiles } from './out.mjs';
import { setPages, textOf } from './data.mjs';

function Words({ id, close }) {
  const o = store.get(id),
    text = textOf(o),
    [todos, setTodos] = useState([]);
  useEffect(() => {
    findTodos(
      text,
      o.pages.flatMap((p) => (p.lines || []).map(([t, x, y, w, h]) => ({ text: t, box: { x, y, w, h } }))),
    ).then(setTodos, () => {});
  }, []);
  const edit = (page) => (t) =>
    setPages(
      id,
      store.peek(id).pages.map((p) => (p.id === page ? { ...p, text: t } : p)),
    );
  return html`<div class="cp-read">${o.pages.map((p, i) => p.text != null && html`<label class="cz-form" key=${p.id}>${o.pages.length > 1 && html`<small>第 ${i + 1} 頁</small>`}<${Area} value=${p.text} onInput=${edit(p.id)} rows=${3} max=${520} aria-label=${`第 ${i + 1} 頁的字`} /></label>`)}
    <${Btn} kind="primary" size="l" block icon="copy" disabled=${!text} onClick=${async () => {
      await copyText(text);
      toast('複製好了');
    }}>複製文字</${Btn}><${Btn} block icon="note" disabled=${!text} onClick=${() => toNote(doneFiles(o), { title: titleOf(o), text }).then(close, (e) => toast(e.message, { tone: 'bad' }))}>放進筆記</${Btn}>
    ${todos.length > 0 && html`<${Section} title="裡面提到的事"><${List}>${todos.map((x, i) => html`<${Found} key=${i} x=${x} />`)}</${List}></${Section}>`}</div>`;
}
export const openText = (id) =>
  sheet(({ close }) => html`<${Words} id=${id} close=${close} />`, {
    title: '裡面的字',
    size: 'm',
    side: !isPhone.peek(),
  });
