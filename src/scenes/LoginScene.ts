import Phaser from 'phaser';
import { SCENES, GAME_WIDTH, GAME_HEIGHT } from '../game/constants';
import { sessionStore } from '../game/SessionStore';
import { login, type LoginError } from '../systems/auth/AuthService';

const FORM_HTML = `
<div style="display:flex; flex-direction:column; align-items:center; gap:22px; font-family:'Noto Sans', sans-serif;">
    <input name="nickname" type="text" maxlength="12" placeholder="닉네임" autocomplete="off"
        style="width:420px; padding:16px 20px; font-size:30px; border-radius:14px; border:3px solid #64748b;
               text-align:center; box-sizing:border-box;">
    <input name="pin" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="번호 (2~4자리 숫자)" autocomplete="off"
        style="width:420px; padding:16px 20px; font-size:30px; border-radius:14px; border:3px solid #64748b;
               text-align:center; letter-spacing:10px; box-sizing:border-box;">
    <button name="submit" type="button"
        style="width:220px; padding:16px 0; font-size:30px; border-radius:14px; border:none;
               background:#4ade80; color:#0f172a; font-weight:bold; cursor:pointer;">
        로그인
    </button>
</div>
`;

/**
 * 부스 진입 시(새로고침 등으로 아예 처음부터 시작할 때) 가장 먼저 보이는 화면.
 * 닉네임+PIN(2~4자리 숫자)으로 로그인 — 이미 등록된 닉네임이면 PIN이 일치해야 하고,
 * 새 닉네임이면 그 자리에서 계정이 만들어진다(AuthService/vite user-store-plugin 참고).
 * 로그인 성공 시 sessionStore에 참가자 아이덴티티를 연결한 뒤 IntroScene으로 넘어간다.
 */
export default class LoginScene extends Phaser.Scene {
    private form!: Phaser.GameObjects.DOMElement;
    private errorText!: Phaser.GameObjects.Text;
    private submitting = false;

    constructor() {
        super(SCENES.LOGIN);
    }

    create(): void {
        this.submitting = false;

        this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'main_bg')
            .setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
        this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0x0a0f1a, 0.55);

        this.add.text(GAME_WIDTH / 2, 300, '브레인테이블에 오신 걸 환영해요', {
            fontSize: '48px', color: '#ffffff', fontStyle: 'bold',
        }).setOrigin(0.5);
        this.add.text(GAME_WIDTH / 2, 370, '닉네임과 번호(2~4자리 숫자)를 입력하고 로그인해주세요', {
            fontSize: '26px', color: '#cbd5e1',
        }).setOrigin(0.5);

        this.form = this.add.dom(GAME_WIDTH / 2, 560).createFromHTML(FORM_HTML);
        const nicknameInput = this.form.getChildByName('nickname') as HTMLInputElement;
        const pinInput = this.form.getChildByName('pin') as HTMLInputElement;
        const submitBtn = this.form.getChildByName('submit') as HTMLButtonElement;

        // PIN 입력창엔 숫자만 남긴다
        pinInput.addEventListener('input', () => {
            pinInput.value = pinInput.value.replace(/\D/g, '').slice(0, 4);
        });

        const trySubmit = () => this.attemptLogin(nicknameInput.value, pinInput.value);
        submitBtn.addEventListener('click', trySubmit);
        nicknameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') trySubmit(); });
        pinInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') trySubmit(); });

        this.errorText = this.add.text(GAME_WIDTH / 2, 760, '', {
            fontSize: '26px', color: '#f87171', wordWrap: { width: 1000 }, align: 'center',
        }).setOrigin(0.5);

        this.events.once('shutdown', () => this.form.destroy());

        // 화면 전환 애니메이션이 끝난 뒤 포커스 — 즉시 focus하면 fadeIn 도중 키 입력이 씹힐 수 있다
        this.time.delayedCall(300, () => nicknameInput.focus());

        this.cameras.main.fadeIn(400, 0, 0, 0);
    }

    private async attemptLogin(nicknameRaw: string, pin: string): Promise<void> {
        if (this.submitting) return;
        const nickname = nicknameRaw.trim();

        if (!nickname) { this.showError('닉네임을 입력해주세요'); return; }
        if (!/^\d{2,4}$/.test(pin)) { this.showError('번호는 2~4자리 숫자로 입력해주세요'); return; }

        this.submitting = true;
        this.showError('로그인 중...', '#94a3b8');

        const result = await login(nickname, pin);
        this.submitting = false;

        if (!result.ok) {
            this.showError(this.messageFor(result.error));
            return;
        }

        sessionStore.setIdentity(result.participantId, nickname, result.lastPlayedGame, result.lastPlayedAt);
        this.goToIntro();
    }

    private messageFor(error: LoginError): string {
        switch (error) {
            case 'PIN_MISMATCH':
                return '번호가 일치하지 않습니다. 다시 확인해주세요';
            case 'LOCAL_UNAVAILABLE':
                return '로그인 서버에 연결할 수 없습니다 (npm run dev/preview로 실행 중인지 확인해주세요)';
            case 'INVALID_INPUT':
            default:
                return '입력값을 다시 확인해주세요';
        }
    }

    private showError(message: string, color = '#f87171'): void {
        this.errorText.setColor(color).setText(message);
    }

    private goToIntro(): void {
        this.cameras.main.fadeOut(300, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => {
            this.scene.start(SCENES.INTRO);
        });
    }
}
