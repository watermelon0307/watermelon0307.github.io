// 考試：倒數、出題練習、錯題本、每一類的答對率。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtShort } from '../../core/time.mjs';
import { Btn, IconBtn, List, Row, Section } from './kit.mjs';
import { Frame } from './bits.mjs';
import { ExamLine } from './home.mjs';
import { accuracy, exams, mistakes, openPaper, papers } from './data.mjs';
import { examForm } from './forms.mjs';
import { paperForm } from './paper-new.mjs';
import { skillName } from './paper.mjs';

export default function Exams() {
  const pane = usePane(), ex = exams(), past = exams({ past: true }).slice(0, 3), now = openPaper(), done = papers({ done: true }), all = mistakes(), due = mistakes({ due: true }), rate = accuracy().filter((s) => s.total >= 3);
  const add = async () => { const e = await examForm(); if (e) pane.go('#/academy/exam/' + e.id); };
  return html`<${Frame} tab="exams" title="考試" wide more=${[{ label: '新增考試', icon: 'calendar-plus', run: add }, { label: '檢討一份考卷', icon: 'scan-text', run: () => pane.go('#/academy/check') }]}><div class="ac-home">
    <div><${Section} title="倒數" action=${html`<${IconBtn} n="plus" label="新增考試" onClick=${add} />`}>${ex.length ? html`<div class="ac-lines">${ex.map((e) => html`<${ExamLine} key=${e.id} e=${e} />`)}</div>` : html`<div class="ac-quiet"><p class="ac-none">記下考試的日期和範圍，就能從前一天往回排讀書時間。</p><${Btn} icon="plus" onClick=${add}>新增考試</${Btn}></div>`}${past.length > 0 && html`<${List}>${past.map((e) => html`<${Row} key=${e.id} title=${e.title} sub=${`${fmtShort(e.startAt)} 考完了`} meta=${e.exam?.score != null ? html`<b class="num">${e.exam.score}</b>` : '記分數'} href=${'#/academy/exam/' + e.id} />`)}</${List}>`}</${Section}>
      <${Section} title="練習卷">${now && html`<${List}><${Row} icon="file-pen-line" title=${now.title} sub=${`做到第 ${(now.at || 0) + 1} 題，共 ${now.questions.length} 題`} meta="接著做" href=${'#/academy/paper/' + now.id} /></${List}>`}<${Btn} kind="primary" size="l" class="ac-go" onClick=${() => paperForm()}>出一份題目</${Btn}>
        ${done.length > 0 && html`<${List}>${done.slice(0, 6).map((p) => html`<${Row} key=${p.id} title=${p.title} sub=${fmtShort(p.doneAt)} meta=${html`<span class="num">${p.result?.right ?? 0}/${p.result?.total ?? p.questions.length}</span>`} href=${'#/academy/paper/' + p.id} />`)}</${List}>`}</${Section}></div>
    <div><${Section} title="錯題本">${all.length ? html`<${List}><${Row} icon="rotate-ccw" title=${due.length ? `今天要再考 ${due.length} 題` : '今天沒有要再考的'} sub=${`一共 ${all.length} 題`} href="#/academy/mistakes" /></${List}>` : html`<p class="ac-none">答錯的題目會收在這裡，隔天再考你一次。</p>`}</${Section}>
      <${Section} title="答對率" note=${rate.length ? '最近 60 份' : ''}>${rate.length ? html`<div class="ac-rate">${rate.map((s) => html`<div key=${s.skill}><span>${skillName(s.skill)}</span><i><u style=${{ width: (s.right / s.total) * 100 + '%' }}></u></i><em class="num">${Math.round((s.right / s.total) * 100)}%</em></div>`)}</div>` : html`<p class="ac-none">做完一份題目就看得到每一類的答對率。</p>`}</${Section}>
      <${Section} title="檢討考卷"><${List}><${Row} icon="scan-text" title="拍照或匯入考卷" sub="切成一題一題，錯的放進錯題本" href="#/academy/check" /></${List}></${Section}></div>
  </div></${Frame}>`;
}
