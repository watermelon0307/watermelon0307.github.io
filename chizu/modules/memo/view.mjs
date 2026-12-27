import { useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';

// 交給筆記依啟動位置使用餘溫備忘錄或這個身分的快速筆記。
export default function Memo() {
  const pane = usePane();
  useEffect(() => { pane.go('#/notes?view=memo', { replace: true }); }, []);
  return null;
}
