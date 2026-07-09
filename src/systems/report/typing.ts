import type { TaskType } from '../trial/types';
import { scoringConfig } from './scoring';

export type TypeCode = 'S_I' | 'S_F' | 'I_S' | 'I_F' | 'F_S' | 'F_I' | 'BALANCED';
export type TendencyStrength = 'balanced' | 'weak' | 'clear';

export interface TypePhrase {
    type_name: string;
    body: string;
    /** PreloadScene에 로드된 캐릭터 이미지 키 (report_type_a ~ report_type_g) */
    imageKey: string;
}

/** 리포트 카드의 3개 점수 막대에 쓰이는 라벨 (Code.md 명칭 그대로) */
export const DOMAIN_LABEL: Record<TaskType, string> = {
    selective: '단순선택',
    inhibition: '억제지속',
    interference: '간섭선택',
};

/** 유형별 캐릭터 이름 + 본문 — assets/report/report.md 기준 (2026-07 개편) */
export const TYPE_PHRASES: Record<TypeCode, TypePhrase> = {
    S_I: {
        type_name: '말보다 손이 먼저 나가는 깡냥이',
        imageKey: 'report_type_a',
        body:
            '타의 추종을 불허하는 재빠른 냥냥펀치로\n' +
            '누구보다 빠르게 목표물을 타격하는 순발력을 가지고 있습니다.\n\n' +
            '다만 명심하세요, 무심코 날린 냥냥펀치의 대상이 쥐인지 집사인지 항상 확인해보는 것이 중요합니다.',
    },
    S_F: {
        type_name: '내가있는곳이 곧 명당 액체냥이',
        imageKey: 'report_type_b',
        body:
            '어디든지 명당으로 만들어 편히 쉴 수 있는 타고난 유연함의 소유자입니다.\n\n' +
            '다만 명심하세요, 잘못된 장소를 선택하면 네모네모고양이가 될 수 있습니다.',
    },
    I_S: {
        type_name: '인내심 만랩 빨래냥이',
        imageKey: 'report_type_c',
        body:
            '고양이 중에 보기 힘들다는 물냥이, 그 중에서도 인내심이 부처의 경지에 도달해야 가능한 빨래냥이입니다.\n' +
            '뛰어난 참을성과 신중함으로 다른 사람들이 찾지 못하는 걸 찾아내고 쉽게 실수하지 않는 것이 특징입니다.\n\n' +
            '다만 명심하세요, 눈에 비눗물이 들어갈 경우 쉬운 문제도 실수할 수 있습니다.',
    },
    I_F: {
        type_name: '의심 만랩 식빵냥이',
        imageKey: 'report_type_d',
        body:
            '당신은 신중한 판단으로 식빵 굽는 자리를 누구보다 잘 찾는 뛰어난 판단력의 소유자입니다.\n' +
            '당신만의 식빵 명당은 다른 고양이들이 감히 찾을 수 없는 상위 1%의 명당입니다.\n\n' +
            '다만 명심하세요, 다른 고양이가 명당을 침범했을 때 "식빵!"을 외치는 건 자제해주세요.',
    },
    F_S: {
        type_name: '아방가르드 힙냥이',
        imageKey: 'report_type_e',
        body:
            '당신은 매우 뛰어난 카리스마의 소유자로 어떤 쥐든지 당신과 마주치면 얼어붙곤 합니다.\n' +
            '특히 혼란 속에서도 집중력을 유지하는 당신만의 힙한 그루브를 가지고 있죠.\n\n' +
            '다만 명심하세요, 때때로 강아지를 쥐로 착각해서 덤볐다가 큰코다칩니다.',
    },
    F_I: {
        type_name: '너만 바라보는 스윗냥이',
        imageKey: 'report_type_f',
        body:
            '누구보다 달콤한 눈빛으로 집사를 바라봐주는 상위 1%의 스윗냥이.\n' +
            '당신의 치명적인 눈빛은 때때로 복잡한 마음을 정리해주는 심쿵을 선사합니다.\n\n' +
            '다만 명심하세요, 당신이 집사를 바라보는 이유가 단순히 집사 얼굴에 츄르가 묻어있어서 그런 건 아닌지?',
    },
    BALANCED: {
        type_name: '밸런스 만랩 잼바른냥이',
        imageKey: 'report_type_g',
        body:
            '항상 발쪽으로 떨어지는 고양이, 항상 잼 바른 쪽으로 떨어지는 식빵..\n' +
            '이 둘을 이어붙인 당신은 어느 하나 치우치지 않은 최고의 밸런스를 자랑합니다!\n\n' +
            '다만 명심하세요, 복잡한 환경 속에서 혹여나 식빵이 떨어진다면 급격하게 밸런스가 무너질 수 있습니다.',
    },
};

export const DISCLAIMER =
    '이 결과는 의학적 진단이나 표준화 심리검사가 아니라, 오늘 게임 수행에서 나타난 개인 내 주의집중 경향을 바탕으로 한 피드백입니다.';

export interface ScoreProfile {
    max_domain: TaskType;
    mid_domain: TaskType;
    min_domain: TaskType;
    max_score: number;
    mid_score: number;
    min_score: number;
    range: number;
    tendency_strength: TendencyStrength;
}

export interface TypeResult {
    type_code: TypeCode;
    type_name: string;
    image_key: string;
    strength_label: string;
    balanced_label: string;
    growth_label: string;
    body: string;
}

/** 명세 18-4: 동점 처리 우선순위 (임시값) */
const TIE_PRIORITY: TaskType[] = ['interference', 'inhibition', 'selective'];

/** 명세 11/12: 개인 내 최고/중간/최저 → 유형 산출 */
export function computeTypeResult(scores: Record<TaskType, number>): { profile: ScoreProfile; result: TypeResult } {
    // 동점 시 우선순위가 높은 도메인이 앞으로 오도록 정렬
    const sorted = (Object.keys(scores) as TaskType[]).sort((a, b) => {
        const diff = scores[b] - scores[a];
        if (diff !== 0) return diff;
        return TIE_PRIORITY.indexOf(a) - TIE_PRIORITY.indexOf(b);
    });

    const [maxD, midD, minD] = sorted;
    const range = scores[maxD] - scores[minD];

    const tendency: TendencyStrength = range < 5 ? 'balanced' : range < 10 ? 'weak' : 'clear';

    let typeCode: TypeCode;
    if (range < scoringConfig.balancedRangeThreshold) {
        typeCode = 'BALANCED';
    } else {
        const codeOf: Record<TaskType, string> = { selective: 'S', inhibition: 'I', interference: 'F' };
        typeCode = `${codeOf[maxD]}_${codeOf[minD]}` as TypeCode;
    }

    const phrase = TYPE_PHRASES[typeCode];
    const profile: ScoreProfile = {
        max_domain: maxD, mid_domain: midD, min_domain: minD,
        max_score: scores[maxD], mid_score: scores[midD], min_score: scores[minD],
        range,
        tendency_strength: tendency,
    };
    const result: TypeResult = {
        type_code: typeCode,
        type_name: phrase.type_name,
        image_key: phrase.imageKey,
        strength_label: DOMAIN_LABEL[maxD],
        balanced_label: DOMAIN_LABEL[midD],
        growth_label: DOMAIN_LABEL[minD],
        body: phrase.body,
    };
    return { profile, result };
}
