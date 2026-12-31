// Only the singer's local file/score enters this queue. No filenames,
// lyrics, pitch readings, song IDs or files are posted to the room.
import { div, el, span, small, icon, action, primary, toast } from '../ui.mjs';
import { bar, stamp, tag, field, note, check, drop, quiet, soft } from './ui.mjs';
import { lyrics, pitch, guide, measure } from '../../call-practice.mjs';

const clock = (seconds) =>
  Number.isFinite(seconds)
    ? [Math.floor(seconds / 60), Math.floor(seconds % 60)].map((n) => String(n).padStart(2, '0')).join(':')
    : '–:–';
const range = (name, value, fn) => {
  const node = el('input', 'st-ktv-slider');
  node.type = 'range';
  node.min = '0';
  node.max = '100';
  node.value = String(value);
  node.setAttribute('aria-label', name);
  node.oninput = () => fn(Number(node.value));
  return node;
};
async function musicType(file) {
  if (!file || file.size < 40 || file.size > 25 * 1024 * 1024) return '';
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const text = String.fromCharCode(...bytes);
  // Avoid interpreting playlists, markup, or remote references as media.
  if (text.startsWith('RIFF') && text.slice(8, 12) === 'WAVE') return 'audio/wav';
  if (text.startsWith('ID3') || (bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0)) return 'audio/mpeg';
  if (text.startsWith('OggS')) return 'audio/ogg';
  if (text.startsWith('fLaC')) return 'audio/flac';
  if (text.slice(4, 8) === 'ftyp') return 'audio/mp4';
  return '';
}
const source = new URL('../../call-score.js', import.meta.url);
const localBook = () => {
  try {
    return window.top.YWSing?.rehearsal;
  } catch {
    return undefined;
  }
};
const parts = { solo: '無詞清唱', duet: '導唱、和聲與伴奏', band: '只留伴奏', alternate: '輪流接唱' };
const styles = { natural: '自然', soft: '柔和', bright: '活潑', ballad: '抒情', bold: '有力' };
const adjust = (v, lo, hi, fallback) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : fallback;
export function karaoke({ sheet, close, valid }, mixer) {
  let active = true,
    track,
    work,
    limit,
    tick,
    playing = false,
    position = 0,
    volume = 45,
    owner = 0;
  let reader,
    practice = measure(),
    result = '',
    signature = '';
  const queue = [];
  const live = () => active && valid();
  const panel = div('st-box st-ktv');
  const badge = tag('本機歌單');
  const title = el('b', 'st-ktv-title');
  const credits = small('');
  const counter = el('output', 'st-ktv-time');
  const lyric = div('st-ktv-lyric');
  const meter = div('st-ktv-pitch');
  const hand = el('i');
  const cursor = el('progress');
  cursor.max = 1;
  cursor.setAttribute('aria-label', '播放進度');
  const controls = div('st-ktv-actions');
  const tools = div('st-ktv-actions');
  const trackIcon = div('st-ktv-disc', icon('music-2', 22));
  const info = bar(trackIcon, div('grow', title, credits), counter);
  const scene = div('st-ktv-scene', info, cursor, lyric);
  panel.append(bar(stamp('music-4', 'WARMTH KTV'), span('grow'), badge), scene, meter, controls, tools);
  function stopPractice() {
    mixer.listen(false);
    reader = null;
    result = '';
    practice = measure();
    meter.replaceChildren();
  }
  function updateMeter(expected) {
    if (!reader) return;
    let heard;
    try {
      heard = reader(pitch);
    } catch {
      heard = null;
    }
    if (heard === null) {
      stopPractice();
      return;
    }
    if (!meter.firstChild) meter.append(small(''), div('st-ktv-gauge', hand));
    const cents = practice.sample(expected, heard);
    const line = heard ? heard.label + ' · ' + heard.hz + ' Hz' : '等待清楚的單音';
    const suffix =
      cents == null ? '' : Math.abs(cents) <= 25 ? ' · 接近導唱' : cents > 0 ? ' · 略高' : ' · 略低';
    meter.firstChild.textContent = line + suffix;
    hand.hidden = !heard;
    hand.style.left = Math.max(2, Math.min(98, 50 + (cents ?? heard?.cents ?? 0) / 2)) + '%';
  }
  function update() {
    if (!live()) return;
    const length = mixer.duration || track?.duration || 0;
    const where = playing ? mixer.seconds : position;
    if (playing && Number.isFinite(length) && length > 0) track.duration = length;
    counter.textContent = track ? clock(where) + ' / ' + (length ? clock(length) : '–:–') : '';
    cursor.value = length ? Math.min(1, where / length) : 0;
    const target = track?.score && playing ? guide(track.score, track.bpm, where, track.shift) : null;
    const line = track?.lines?.findLast((x) => x.start <= where);
    const alternate = track?.part === 'alternate';
    const myTurn = target && target.bar % 2 === 0;
    const cue = alternate ? (myTurn ? '換你唱 · ' : '聽導唱 · ') : '';
    const syllable = target && track.cues?.[target.index];
    const label = target
      ? cue + '第 ' + target.bar + ' 小節　' + target.beat + ' 拍 · ' + target.label + (syllable ? ' ' + syllable : '')
      : line?.text;
    lyric.textContent = playing ? label || '♪' : result || '';
    lyric.hidden = !lyric.textContent;
    updateMeter(alternate && !myTurn ? null : target);
  }
  function refresh() {
    if (!live()) return;
    clearInterval(tick);
    if (!mixer.canShare && reader) stopPractice();
    if (playing || reader) tick = setInterval(update, 120);
    update();
    trackIcon.classList.toggle('rotating', playing);
    panel.dataset.playing = playing ? (mixer.sharing ? 'room' : 'local') : 'off';
    badge.textContent = playing
      ? mixer.sharing
        ? '全房播放中'
        : '只有我聽見'
      : position
        ? '已暫停'
        : '本機歌單 · ' + queue.length;
    title.textContent = track?.title || '選一段原創伴奏';
    credits.textContent =
      track?.info || (mixer.canShare ? '確認後才會播放給房間裡的星友' : '關麥時可以自己試聽');
    cursor.hidden = !track;
    controls.replaceChildren();
    tools.replaceChildren();
    if (track) {
      controls.append(
        playing
          ? primary('暫停播放', () => halt(true), 'pause')
          : mixer.canShare
            ? primary(position ? '繼續全房播放' : '播放給全房', confirmRoom, 'audio-lines')
            : primary(position ? '繼續試聽' : '自己試聽', () => play(mixer.permit(false)), 'play'),
      );
      if (playing || position) controls.append(quiet('停止', () => halt(false), 'x'));
      if (queue.length > 1)
        controls.append(
          soft('下一首', () => select(queue[(queue.indexOf(track) + 1) % queue.length]), 'chevron-right'),
        );
      controls.append(action('sliders-horizontal', '伴奏設定', settings));
    }
    tools.append(soft('歌單', playlist, 'list-music'), soft('合成導唱', () => compose(), 'music-2'));
    if (mixer.canShare) tools.append(quiet(reader ? '關閉音準' : '練習音準', tune, 'mic'));
  }
  function halt(pause = false) {
    ++owner;
    position = pause ? mixer.seconds : 0;
    result = reader ? practice.report() : '';
    playing = false;
    mixer.stop();
    refresh();
  }
  function select(row) {
    halt();
    practice = measure();
    result = '';
    track = row;
    refresh();
  }
  async function play(permit) {
    if (!live()) return;
    if (!track || playing || !permit) return toast('請重新確認麥克風與房間連線。');
    const my = ++owner;
    let finished = false;
    practice = measure();
    result = '';
    const ok = await permit(track.blob, position, volume / 100, () => {
      if (owner !== my || !live()) return;
      finished = true;
      playing = false;
      position = 0;
      result = reader ? practice.report() : '';
      refresh();
    });
    if (!live() || my !== owner) return;
    if (!ok) {
      toast('未能播放，請檢查權限或音訊格式。');
      return;
    }
    if (finished) return;
    playing = true;
    refresh();
  }
  function confirmRoom() {
    const permit = mixer.permit(true),
      item = track;
    if (!permit || !item) return;
    let rights = false;
    sheet('播放給全房？', [
      div(
        'st-content',
        el('b', '', item.title),
        note('在場和之後加入的人都能聽見你的麥克風和這段聲音。關麥會立即停止。歌詞與檔名只留在你的裝置。'),
        check('我有這段作品、伴奏與人聲的公開播放權', false, (v) => (rights = v)),
        primary(
          '同意並播放',
          () => {
            if (!rights) return toast('請先確認取得播放權。');
            close();
            if (item === track && live()) return play(permit);
          },
          'audio-lines',
        ),
      ),
    ]);
  }
  function tune() {
    if (reader) {
      stopPractice();
      refresh();
      return;
    }
    const permit = mixer.canShare;
    if (!permit) return;
    sheet('音準練習', [
      div(
        'st-content',
        note('只在你已開麥時分析自己的音高。音訊不錄製，音準結果只有你看得到。請戴耳機減少串音。'),
        note('合成導唱只比較有效單音與參考音的距離，可唱不同八度。結果為近似值。'),
        primary(
          '開始練習',
          () => {
            close();
            if (!live() || !mixer.canShare) return;
            reader = mixer.listen(true);
            practice = measure();
            result = '';
            refresh();
          },
          'mic',
        ),
      ),
    ]);
  }
  function settings() {
    const item = track;
    if (!item) return;
    const length = mixer.duration || item.duration || 0;
    const level = el('output', '', volume + '%');
    const cfg = div(
      'st-content',
      bar(el('b', '', '伴奏音量'), span('grow'), level),
      range('伴奏音量', volume, (v) => {
        volume = v;
        level.textContent = v + '%';
        mixer.volume(v / 100);
      }),
    );
    if (length > 0 && Number.isFinite(length)) {
      const value = playing ? mixer.seconds : position;
      const label = el('output', '', clock(value));
      cfg.append(
        bar(el('b', '', '位置'), span('grow'), label),
        range('播放位置', (value * 100) / length, (v) => {
          if (item !== track) return;
          const at = Math.max(0, Math.min(length - 0.05, (length * v) / 100));
          label.textContent = clock(at);
          if (playing) mixer.seek(at);
          else position = at;
          update();
        }),
      );
    }
    if (item.score)
      cfg.append(soft('改編成另一版', () => compose(item), 'music-2'));
    if (!item.score) {
      const file = el('input', 'field');
      file.type = 'file';
      file.accept = '.lrc,text/plain';
      file.onchange = async () => {
        const f = file.files[0];
        file.value = '';
        if (!f) return;
        try {
          if (f.size > 60000) throw Error();
          const lines = lyrics(await f.text());
          if (!lines.length) throw Error();
          if (!live() || item !== track) return;
          item.lines = lines;
          close();
          toast('已加入 ' + lines.length + ' 句歌詞。');
          update();
        } catch {
          if (live()) toast('沒有讀到時間標記，請選 60 KB 以內的 LRC。');
        }
      };
      cfg.append(field('加入自己的 LRC 同步歌詞', file));
      if (item.lines?.length)
        cfg.append(
          quiet(
            '移除歌詞',
            () => {
              item.lines = [];
              close();
              update();
            },
            'trash-2',
          ),
        );
    }
    cfg.append(note('離房時清除這次歌單。建議戴耳機，避免伴奏回授。'));
    sheet('伴奏設定', [cfg]);
  }
  function playlist() {
    const list = div('st-content');
    const file = el('input', 'field');
    file.type = 'file';
    file.accept = 'audio/wav,audio/mp3,audio/mpeg,audio/ogg,audio/mp4,audio/flac,.m4a';
    file.onchange = async () => {
      const value = file.files[0];
      file.value = '';
      if (!value || !live()) return;
      if (queue.length >= 8) return toast('歌單已滿，請先移除一首。');
      let type = '';
      try {
        type = await musicType(value);
      } catch {}
      if (!live() || !file.isConnected) return;
      if (!type) return toast('請選擇 25 MB 以內的音訊檔。');
      if (queue.length >= 8) return;
      const item = {
        title: value.name.replace(/\.[^.]*$/u, '').slice(0, 60) || '本機音訊',
        info: '我的音檔 · 只在本機',
        blob: value.slice(0, value.size, type),
      };
      queue.push(item);
      if (!playing) select(item);
      else refresh();
      close();
    };
    list.append(
      field('加入自己的音檔', file),
      note('限原創或已授權作品。每首最多 25 MB，可暫放 8 首。只有按下分享並確認後，全房才會聽見。'),
    );
    if (localBook()) list.append(soft('從角色歌本選曲', () => book(list), 'book-open'));
    for (const [index, item] of queue.entries()) {
      const idx = index + 1;
      const pick = quiet(
        item.title,
        () => {
          select(item);
          close();
        },
        item === track ? 'check' : 'music-2',
      );
      pick.classList.add('grow');
      list.append(
        bar(
          pick,
          index > 0 &&
            action('arrow-up', '上移第 ' + idx + ' 首', () => {
              queue.splice(index, 1);
              queue.splice(index - 1, 0, item);
              playlist();
            }),
          action('trash-2', '移除第 ' + idx + ' 首', () => {
            queue.splice(index, 1);
            if (track === item) select(queue[index] || queue[0]);
            else refresh();
            playlist();
          }),
        ),
      );
    }
    sheet('我的歌單', [list]);
  }
  async function book(container) {
    if (!live() || !container.isConnected) return;
    if (queue.length >= 8) return toast('歌單已滿，請先移除一首。');
    const choices = div('st-content', note('只顯示你在通話中收藏的本機哼唱。旋律會重新合成，不會傳送角色、歌名或歌本。'));
    const msg = note('正在讀取這台裝置的歌本…');
    choices.append(msg);
    sheet('通話旋律', [choices]);
    const present = () => live() && choices.isConnected;
    try {
      const read = localBook();
      const items = await read();
      if (!present()) return;
      if (!items.length) {
        msg.textContent = '還沒有收藏。可以先在通話的「唱歌」裡收藏本機哼唱。';
        return;
      }
      msg.remove();
      let first = 0;
      const more = quiet('更多旋律', add, 'chevron-down');
      function add() {
        more.remove();
        for (const row of items.slice(first, first + 20)) {
          const pick = soft(row.title, async () => {
            if (!present() || work || read !== localBook()) return;
            pick.disabled = true;
            try {
              const track = await read(row.id);
              if (!present() || read !== localBook()) return;
              if (!track) return toast('這首旋律已移除，請重新選擇。');
              compose(track);
            } catch {
              if (present()) toast('這次沒有讀到旋律，請重試。');
            } finally {
              pick.disabled = false;
            }
          }, 'music-2');
          pick.classList.add('grow');
          choices.append(bar(pick, small(adjust(row.bpm, 55, 175, 90) + ' BPM')));
        }
        first += 20;
        if (first < items.length) choices.append(more);
      }
      add();
    } catch {
      if (present()) msg.textContent = '未能讀取歌本。請確認這台裝置已允許儲存。';
    }
  }
  function finishWork() {
    clearTimeout(limit);
    work?.terminate();
    work = null;
  }
  function compose(preset) {
    if (work) return toast('正在合成。');
    if (queue.length >= 8) return toast('歌單已滿，請先移除一首。');
    const saved = preset?.prefs || {};
    let bpm = adjust(saved.bpm, 55, 175, 90),
      shift = adjust(saved.shift, -12, 12, 0),
      part = preset?.part || (preset ? 'alternate' : 'duet'),
      style = Object.hasOwn(styles, saved.singStyle) ? saved.singStyle : 'natural';
    const signed = () => (shift > 0 ? '+' : '') + shift + ' 半音';
    const key = el('output', '', signed());
    const pitch = range('導唱升降調', shift, (v) => {
      shift = v;
      key.textContent = signed();
    });
    pitch.min = -12;
    pitch.max = 12;
    pitch.value = shift;
    const shown = el('output', '', bpm + ' BPM');
    const tempo = range('導唱速度', bpm, (v) => {
      bpm = v;
      shown.textContent = v + ' BPM';
    });
    tempo.min = 55;
    tempo.max = 175;
    tempo.value = bpm;
    const create = () => {
      if (!live() || work) return;
      let worker;
      try {
        worker = work = new Worker(source, { name: 'warmth-ktv' });
      } catch {
        return toast('這台裝置未能開啟本機合成。');
      }
      close();
      toast('本機合成中…');
      const fail = () => {
        if (work !== worker) return;
        finishWork();
        if (live()) toast('沒有完成合成，請再試一次。');
      };
      worker.onmessage = ({ data }) => {
        if (work !== worker) return;
        if (!data?.wav || !data?.score) {
          fail();
          return;
        }
        finishWork();
        if (!live() || queue.length >= 8) return;
        const item = {
          title: preset?.title || '星光練習曲 · ' + (queue.length + 1),
          info: (part === 'duet' ? '合聲' : parts[part]) + ' · ' + bpm + ' BPM' + (shift ? ' · ' + signed() : ''),
          bpm,
          shift,
          part,
          prefs: data.prefs,
          duration: data.timeline.total,
          cues: data.timeline.events.map((event) => event.cue),
          score: data.score,
          blob: new Blob([data.wav], { type: 'audio/wav' }),
        };
        queue.push(item);
        if (!playing) select(item);
        else refresh();
        toast('已加入歌單。');
      };
      worker.onerror = fail;
      limit = setTimeout(fail, preset?.score?.notes?.at(-1)?.tick >= 32 ? 36000 : 16000);
      worker.postMessage({
        score: preset?.score,
        seed: crypto.getRandomValues(new Uint32Array(1))[0],
        prefs: {
          bpm,
          shift,
          alternate: part === 'alternate',
          vibrato: adjust(saved.vibrato, 0, 100, 38),
          breath: adjust(saved.breath, 0, 100, 15),
          feeling: adjust(saved.feeling, 0, 100, 70),
          singStyle: style,
          humColor: ['round','open'].includes(saved.humColor) ? saved.humColor : 'nasal',
          harmonyColor: ['nasal','open'].includes(saved.harmonyColor) ? saved.harmonyColor : 'round',
          room: adjust(saved.room, 0, 100, 12),
          lowDb: adjust(saved.lowDb, -9, 9, 0),
          midDb: adjust(saved.midDb, -9, 9, 0),
          highDb: adjust(saved.highDb, -9, 9, 0),
          compress: adjust(saved.compress, 0, 100, 0),
          lead: part === 'band' ? 0 : 80,
          backing: part === 'solo' ? 0 : 80,
          harmony: part === 'duet' ? 54 : 0,
        },
      });
    };
    sheet('合成導唱', [
      div(
        'st-content',
        note(preset ? '改編「' + preset.title + '」，保留原曲。' : '本機合成四小節無詞旋律，不使用真人或角色錄音。'),
        field(
          '聲部',
          drop(
            '聲部',
            Object.entries(parts),
            part,
            (v) => (part = v),
          ),
        ),
        field(
          '唱法',
          drop(
            '唱法',
            Object.entries(styles),
            style,
            (v) => (style = v),
          ),
        ),
        bar(el('b', '', '速度'), span('grow'), shown),
        tempo,
        bar(el('b', '', '升降調'), span('grow'), key),
        pitch,
        note('輪流接唱時，奇數小節聽導唱，偶數小節由你唱。'),
        primary('合成並加入歌單', create, 'music-2'),
      ),
    ]);
  }
  return {
    panel,
    sync() {
      if (!live()) return;
      const now = [!!mixer.canShare, !!mixer.sharing].join('/');
      if (signature !== now) {
        signature = now;
        refresh();
      }
    },
    dispose() {
      active = false;
      ++owner;
      clearInterval(tick);
      stopPractice();
      finishWork();
      mixer.stop();
      queue.length = 0;
      track = null;
      panel.remove();
    },
  };
}
