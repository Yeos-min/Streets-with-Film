// 「UI」 카메라 들기·내리기(2026-12-15, 예오스가 정한 것: 기획 md 15장, 시안 「카메라 들기·내리기」).
// - 든 상태: PC는 Esc로 마우스가 풀린 때(LCD·필름 띠·아이콘이 나온다), 폰은 카메라 아이콘으로 카메라 판을 연 때. 내린 상태: 걷는 중.
// - 들 때(0.4초): 장면이 살짝 내려앉았다 올라오며 3% 확대, 초점이 흐렸다 맞는다. 가장자리가 어두워진다(뷰파인더).
//   LCD는 0.2초쯤에 켜지는데 처음 0.1초는 세그먼트가 전부(88) 켜졌다가 값이 뜬다. 필름 띠(폰은 릴)가 올라오고 아이콘이 뜬다.
// - 내릴 때(0.4초): LCD 값이 먼저 꺼지고 꺼진 세그먼트가 한 번 옅게 번쩍이며 사라진다(잔광). 필름 띠·릴이 내려가고, 장면이 살짝 흔들리며 원래 크기, 가장자리가 밝아진다. 걷는 중 한 줄이 다시 켜진다.
// - 흐림은 화면 위 CSS로 건다(렌즈 효과 fx/lens.js의 흐림은 조리개가 켜졌을 때만 돌아서, 전환 때마다 켜고 끄면 화면 처리가 흔들린다. Claude).
// - 처음 화면이 떠 있는 동안은 하지 않는다. 마우스를 잠글 수 없는 창(누른 채 끌어서 둘러보기)에서는 잠기고 풀리는 일이 없어서 저절로 안 한다. UI를 숨긴 동안에도 카메라를 들면 판이 뜨고(걷는 중 한 줄은 숨긴 채), 내리면 다시 숨긴 화면(2026-12-15 23:20 예오스). 움직임 줄이기 설정이면 장면은 안 움직이고 나타나고 사라지기만.
// 수치는 시안 그대로(Claude가 정했다): 0.4초, 확대 3%, 내려앉기 16px(내릴 때 12px), 흐림 5px(내릴 때 3px), 가장자리 어둠.
const T = 400, INK = '#ff9a4a';

export class CamRaise {
  /** view: 장면을 담은 칸(main.js의 #view) */
  constructor({ view }) {
    this.view = view; this.raised = false; this.tm = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.css();
    const vig = (this.vig = document.createElement('div')); vig.id = 'camVig'; vig.setAttribute('aria-hidden', 'true'); document.body.append(vig);
    const b = document.body.classList;
    document.addEventListener('pointerlockchange', () => { if (b.contains('touch')) return; this.set(!document.pointerLockElement); });
    document.addEventListener('dusk-cam', () => this.set(b.contains('cam-open')));
  }
  css() {
    const s = document.createElement('style'), on = 'body';
    s.textContent = `
#camVig { position: fixed; inset: 0; z-index: 8; pointer-events: none; opacity: 0; background: radial-gradient(ellipse 75% 70% at 50% 45%, transparent 55%, rgba(0, 0, 0, 0.72) 100%); transition: opacity ${T}ms ease; }
body.cam-up #camVig { opacity: 1; }
${on}.cam-raise #lcd { animation: crIn ${T}ms linear both; }
${on}.cam-raise #lcd .sg i { animation: crGhost ${T}ms linear both; } ${on}.cam-raise #lcd .sg b { animation: crVal ${T}ms linear both; }
${on}.cam-raise #strip { animation: crStripIn ${T}ms cubic-bezier(.2, .7, .3, 1) both; } ${on}.cam-raise #mix, ${on}.cam-raise:not(.touch) #icons { animation: crFade ${T}ms linear both; }
${on}.cam-raise #reel.l { animation: crReelL ${T}ms cubic-bezier(.2, .7, .3, 1) both; } ${on}.cam-raise #reel.p { animation: crReelP ${T}ms cubic-bezier(.2, .7, .3, 1) both; }
@keyframes crIn { 0%, 52% { opacity: 0; } 53%, 100% { opacity: 1; } }
@keyframes crGhost { 0%, 52% { color: rgba(255, 154, 74, 0.08); text-shadow: none; } 53%, 80% { color: ${INK}; text-shadow: 0 0 8px rgba(255, 120, 40, 0.8); } 81%, 100% { color: rgba(255, 154, 74, 0.08); text-shadow: none; } }
@keyframes crVal { 0%, 80% { opacity: 0; } 81%, 100% { opacity: 1; } }
@keyframes crStripIn { from { transform: translateY(100%); } to { transform: none; } }
@keyframes crFade { 0%, 42% { opacity: 0; } 100% { opacity: 1; } }
@keyframes crReelL { from { opacity: 0; transform: translateX(80px); } to { opacity: 1; transform: none; } }
@keyframes crReelP { from { opacity: 0; transform: translateY(80px); } to { opacity: 1; transform: none; } }
${on}.cam-lower #lcd[hidden] { display: block !important; animation: crOut ${T}ms linear both; }
${on}.cam-lower #lcd .sg i { animation: crGhostOut ${T}ms linear both; } ${on}.cam-lower #lcd .sg b { animation: crValOut ${T}ms linear both; }
${on}.cam-lower #strip[hidden] { display: flex !important; animation: crStripOut ${T}ms cubic-bezier(.5, 0, .8, .4) both; }
${on}.cam-lower #mix[hidden] { display: flex !important; animation: crFadeOut ${T}ms linear both; }
${on}.cam-lower:not(.touch) #icons[hidden] { display: flex !important; animation: crFadeOut ${T}ms linear both; }
${on}.cam-lower #reel.l[hidden] { display: block !important; animation: crReelLOut ${T}ms cubic-bezier(.5, 0, .8, .4) both; } ${on}.cam-lower #reel.p[hidden] { display: block !important; animation: crReelPOut ${T}ms cubic-bezier(.5, 0, .8, .4) both; }
${on}.cam-lower #hud { animation: crHud ${T}ms linear both; }
@keyframes crOut { 0%, 10% { opacity: 1; } 50%, 100% { opacity: 0; } }
@keyframes crValOut { 0% { opacity: 1; } 10%, 100% { opacity: 0; } }
@keyframes crGhostOut { 0% { color: rgba(255, 154, 74, 0.08); text-shadow: none; } 10% { color: rgba(255, 154, 74, 0.35); text-shadow: 0 0 6px rgba(255, 120, 40, 0.5); } 50%, 100% { color: rgba(255, 154, 74, 0.08); text-shadow: none; } }
@keyframes crStripOut { 0% { transform: none; } 80%, 100% { transform: translateY(100%); } }
@keyframes crFadeOut { 0% { opacity: 1; } 35%, 100% { opacity: 0; } }
@keyframes crReelLOut { 0% { opacity: 1; transform: none; } 80%, 100% { opacity: 0; transform: translateX(80px); } }
@keyframes crReelPOut { 0% { opacity: 1; transform: none; } 80%, 100% { opacity: 0; transform: translateY(80px); } }
${on}.cam-lower #lcd[hidden], ${on}.cam-lower #strip[hidden], ${on}.cam-lower #mix[hidden], ${on}.cam-lower #icons[hidden], ${on}.cam-lower #reel[hidden] { pointer-events: none !important; } /* 사라지는 중인 것은 누름을 받지 않는다(느린 기기에서 정리가 늦어도) */
@keyframes crHud { 0%, 75% { opacity: 0; } 100% { opacity: 1; } }`;
    document.head.append(s);
  }
  set(up) {
    const b = document.body.classList;
    if (up === this.raised || b.contains('prestart')) return; // 처음 화면이 떠 있을 때는 하지 않는다(처음 화면을 누르면 바로 걷는다)
    this.raised = up; b.toggle('cam-up', up);
    clearTimeout(this.tm); b.remove('cam-raise', 'cam-lower'); void document.body.offsetWidth; // 빨리 번갈아 눌러도 처음부터 다시
    b.add(up ? 'cam-raise' : 'cam-lower'); this.tm = setTimeout(() => b.remove('cam-raise', 'cam-lower'), T + 30);
    this.scene(up);
  }
  /** 장면: 들 때는 내려앉았다 올라오며 3% 확대하고 흐렸다 맞는다. 든 동안 3% 확대를 그대로 둔다 */
  scene(up, instant) {
    const v = this.view; this.anim?.cancel();
    const hold = up ? 'scale(1.03)' : 'none';
    if (instant || this.calm) { v.style.transform = hold; v.style.filter = ''; return; }
    const k = up ? [{ transform: 'none', filter: 'blur(0px)' }, { offset: 0.375, transform: 'translateY(16px) scale(1.012)', filter: 'blur(5px)' }, { transform: 'scale(1.03)', filter: 'blur(0px)' }]
      : [{ transform: 'scale(1.03)', filter: 'blur(0px)' }, { offset: 0.375, transform: 'translateY(12px) scale(1.016)', filter: 'blur(3px)' }, { transform: 'none', filter: 'blur(0px)' }];
    v.style.transform = hold; v.style.filter = '';
    this.anim = v.animate(k, { duration: T, easing: 'ease-in-out' });
  }
}
