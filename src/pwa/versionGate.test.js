import { describe, it, expect } from 'vitest';
import { isNewerBuild, parseBuildVersion, formatBuildVersion, describeUpdate } from './versionGate';

describe('isNewerBuild 版本閘門', () => {
    it('完全相同不是新版', () => {
        expect(isNewerBuild('2.14.0-abc1234', '2.14.0-abc1234')).toBe(false);
    });
    it('semver 較新是新版', () => {
        expect(isNewerBuild('2.15.0-aaaaaaa', '2.14.0-bbbbbbb')).toBe(true);
    });
    it('semver 較舊（CDN 殘留）忽略', () => {
        expect(isNewerBuild('2.13.0-aaaaaaa', '2.14.0-bbbbbbb')).toBe(false);
    });
    it('同 semver 不同雜湊是新版', () => {
        expect(isNewerBuild('2.14.0-aaaaaaa', '2.14.0-bbbbbbb')).toBe(true);
    });
    it('semver 用數值比較：2.10.0 比 2.9.9 新', () => {
        expect(isNewerBuild('2.10.0-aaaaaaa', '2.9.9-bbbbbbb')).toBe(true);
        expect(isNewerBuild('2.9.9-aaaaaaa', '2.10.0-bbbbbbb')).toBe(false);
    });
    it('解析不了時字串不同就放行，空值不放行', () => {
        expect(isNewerBuild('dev', '2.14.0-abc1234')).toBe(true);
        expect(isNewerBuild('', '2.14.0-abc1234')).toBe(false);
        expect(isNewerBuild('2.14.0-abc1234', undefined)).toBe(false);
    });
});

describe('parseBuildVersion / formatBuildVersion', () => {
    it('解析版本與雜湊', () => {
        expect(parseBuildVersion('v2.14.0-ABC1234')).toEqual({ semver: [2, 14, 0], hash: 'abc1234' });
        expect(parseBuildVersion('2.14.0')).toBeNull();
    });
    it('通知卡版本說明', () => {
        expect(describeUpdate('2.14.1-fffffff', '2.14.0-abc1234')).toBe('新版 v2.14.1（目前 v2.14.0）');
        expect(describeUpdate('2.14.0-fffffff', '2.14.0-abc1234')).toBe('新版 v2.14.0（fffffff）（目前 v2.14.0（abc1234））');
        expect(describeUpdate(null, '2.14.0-abc1234')).toBe('');
    });
    it('顯示給老師看的版本文字', () => {
        expect(formatBuildVersion('2.14.0-abc1234')).toBe('v2.14.0（abc1234）');
    });
});
