import Phaser from 'phaser';

/**
 * 메인 테마(오프닝 배경음악)를 씬 전환과 무관하게 계속 재생하기 위한 싱글턴.
 * Phaser의 사운드 매니저는 게임 전역에서 공유되므로(씬마다 새로 생기지 않음),
 * 사운드 인스턴스를 특정 씬에 속박하지 않고 여기서 하나만 관리하면 씬이
 * 바뀌어도(Intro → GameSelect) 끊기지 않고 이어진다.
 *
 * 인트로 → 게임선택 화면까지는 이 테마가 이어지고, 게임선택에서 실제 게임을
 * 고르면(카메라 체크/튜토리얼 음악으로 전환) 멈춘다.
 */
class MusicService {
    private theme: Phaser.Sound.BaseSound | null = null;

    /** 이미 재생 중이면 아무것도 하지 않는다 — 씬 재진입 시 중복 재생 방지 */
    playMainTheme(scene: Phaser.Scene): void {
        if (this.theme?.isPlaying) return;
        if (!this.theme) {
            this.theme = scene.sound.add('music_opening');
        }
        this.theme.play({ loop: true, volume: 0.5 });
    }

    stopMainTheme(): void {
        if (!this.theme) return;
        this.theme.stop();
        this.theme.destroy();
        this.theme = null;
    }
}

export const musicService = new MusicService();
