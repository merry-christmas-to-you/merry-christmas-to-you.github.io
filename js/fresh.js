// 打开时核对版本号：手机里存的是旧版，就换成新版再显示。已经动手了就不打断，下次再换
const mine = document.querySelector('meta[name=v]')?.content;
const start = location.href; // 旧版可能读不懂新信，会把链接里的信清掉，换新前要放回去
let busy = false;
for (const k of ['pointerdown', 'keydown', 'input']) addEventListener(k, () => { busy = true; }, { capture: true, once: true });
async function check() {
  if (!mine) return;
  const r = await fetch(`v.txt?t=${Date.now()}`, { cache: 'no-store' });
  const now = r.ok ? (await r.text()).trim() : '';
  if (!/^[0-9a-f]{10}$/.test(now) || now === mine || sessionStorage.getItem('v') === now) return;
  await fetch(location.pathname, { cache: 'reload' }); // 把存着的旧首页换掉
  if (busy) return;
  sessionStorage.setItem('v', now); // 每个新版只换一次，不会来回刷
  history.replaceState(null, '', start);
  location.reload();
}
check().catch(() => {}); // 没网或不让用存储：照旧打开
