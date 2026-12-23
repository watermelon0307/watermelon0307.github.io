// F4：開一張新的便利貼，浮在所有視窗上面（瀏覽器做不到時就在便利貼牆上打開）。
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { toast } from '../../core/ui.mjs';
import { canFloat, floatNote } from '../sticky/float.mjs';

export async function floatNew() {
  if (!canFloat()) {
    toast('這個瀏覽器不能浮在其他視窗上面，先貼在便利貼牆上。');
    return go('#/sticky?new=1');
  }
  const o = store.create('sticky', { title: '', content: '' }, { label: '新增便利貼' });
  await floatNote(o.id);
}
