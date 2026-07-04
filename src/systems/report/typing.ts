import type { TaskType } from '../trial/types';
import { scoringConfig } from './scoring';

export type TypeCode = 'S_I' | 'S_F' | 'I_S' | 'I_F' | 'F_S' | 'F_I' | 'BALANCED';
export type TendencyStrength = 'balanced' | 'weak' | 'clear';

export interface TypePhrase {
    type_name: string;
    summary: string;
    mission: string;
}

/** 명세 14-1: 기능별 사용자 라벨 */
export const DOMAIN_LABEL: Record<TaskType, string> = {
    selective: '목표 포착',
    inhibition: '브레이크',
    interference: '방해 무시',
};

/** 명세 14-2: 유형별 핵심 문구 */
export const TYPE_PHRASES: Record<TypeCode, TypePhrase> = {
    S_I: {
        type_name: '반응속도 미쳤냥',
        summary: '목표나 단서를 빠르게 찾아내는 힘이 돋보였어요. 다만 함정 자극에서는 한 박자 멈추는 연습이 도움이 돼요.',
        mission: '답이 보여도 3초 확인하기',
    },
    S_F: {
        type_name: '잘찾았냥',
        summary: '목표 단서를 잘 찾아내는 편이에요. 다만 주변 정보가 많을수록 핵심을 계속 붙잡는 연습이 도움이 돼요.',
        mission: '지금 찾아야 하는 정보 하나 먼저 정하기',
    },
    I_S: {
        type_name: '꾹참았냥',
        summary: '멈춰야 할 때 멈추는 힘이 돋보였어요. 다만 목표가 보였을 때 조금 더 빠르게 포착하는 연습이 도움이 돼요.',
        mission: '쉬운 문제는 오래 붙잡지 않고 먼저 풀기',
    },
    I_F: {
        type_name: '신중하냥',
        summary: '신중하게 반응을 조절하는 힘이 돋보였어요. 다만 정보가 많아질수록 핵심과 부가정보를 나누어 보는 연습이 도움이 돼요.',
        mission: '조건, 질문, 보기를 나눠서 보기',
    },
    F_S: {
        type_name: '오히려좋냥',
        summary: '방해 속에서도 중심 정보를 따라가는 힘이 돋보였어요. 다만 처음 목표 단서를 빠르게 찾는 연습이 도움이 돼요.',
        mission: '질문이 요구하는 키워드 먼저 표시하기',
    },
    F_I: {
        type_name: '한곳만보냥',
        summary: '복잡한 상황에서도 핵심을 잡아내는 힘이 돋보였어요. 다만 함정 자극 앞에서는 한 박자 멈춰 확인하는 연습이 도움이 돼요.',
        mission: '정답처럼 보이는 오답 한 번 의심하기',
    },
    BALANCED: {
        type_name: '육각형이다냥',
        summary: '세 가지 주의기능이 비교적 고르게 나타났어요. 특정 기능 하나보다 전체 집중 리듬을 유지하는 전략이 도움이 돼요.',
        mission: '공부 시간을 짧게 나누고 중간 점검하기',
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
    strength_label: string;
    balanced_label: string;
    growth_label: string;
    summary: string;
    mission: string;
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
        strength_label: DOMAIN_LABEL[maxD],
        balanced_label: DOMAIN_LABEL[midD],
        growth_label: DOMAIN_LABEL[minD],
        summary: phrase.summary,
        mission: phrase.mission,
    };
    return { profile, result };
}
