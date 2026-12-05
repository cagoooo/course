import { describe, it, expect } from 'vitest';
import { maskName } from './maskName';

describe('maskName 老師姓名去識別化', () => {
    it('三字姓名遮中間', () => expect(maskName('黃小楊')).toBe('黃O楊'));
    it('兩字姓名遮第二字', () => expect(maskName('林安')).toBe('林O'));
    it('四字姓名保留頭尾', () => expect(maskName('歐陽小明')).toBe('歐OO明'));
    it('英文名保留頭尾', () => expect(maskName('Gary')).toBe('G**y'));
    it('前後空白會去掉', () => expect(maskName(' 陳大文 ')).toBe('陳O文'));
    it('單字、空值與非字串原樣回傳', () => {
        expect(maskName('李')).toBe('李');
        expect(maskName('')).toBe('');
        expect(maskName(undefined)).toBe(undefined);
    });
});
