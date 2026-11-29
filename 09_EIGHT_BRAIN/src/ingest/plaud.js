// PLAUD NotePin 取り込みアダプタ
//
// 優先順位（公式の方法を優先）:
//   1. PLAUD アプリ／Web の公式エクスポート（文字起こし TXT・SRT、要約 Markdown/TXT）を本人が書き出して渡す … MVPの既定
//   2. Plaud Developer Platform（公式・ベータ・パートナー申請制）… 資格情報と利用規約の確認後に有効化
//   3. 非公式API・画面スクレイピング・他人のアカウント … 使わない（実装しない）
//
// 公式エクスポートの細かな書式は版によって違う可能性があるため、複数の書式を受け付け、
// 解析できない行はエラーとして返す（黙って捨てない）。

import { parseOffset } from '../util.js';

/**
 * 文字起こしテキストを [{offsetSec, speakerLabel, text}] に変換する。
 * 対応書式:
 *   A) "00:00:05 Speaker 1" の次の行から本文（空行まで）
 *   B) "[00:05] Speaker 1: 本文"  /  "Speaker 1 [00:00:05]: 本文"
 *   C) SRT（番号・時刻行・"Speaker 1: 本文"）
 */
export function parseTranscript(raw) {
  const text = String(raw).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  if (/^\d+\n\d{2}:\d{2}:\d{2}[,.]\d{3} --> /m.test(text)) return parseSrt(text);

  const segments = [];
  const errors = [];
  const lines = text.split('\n');
  const headerA = /^(\d{1,2}:\d{2}(?::\d{2})?)\s+(.+?)\s*$/; // "00:00:05 Speaker 1"
  const inlineB1 = /^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*([^:：]+?)\s*[:：]\s*(.+)$/;
  const inlineB2 = /^([^\[\]:：]+?)\s*\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*[:：]\s*(.+)$/;
  let cur = null;
  const flush = () => {
    if (cur && cur.text.trim()) segments.push({ ...cur, text: cur.text.trim() });
    cur = null;
  };
  lines.forEach((line, i) => {
    const l = line.trim();
    if (!l || l.startsWith('#')) {
      flush();
      return;
    }
    let m;
    if ((m = l.match(inlineB1))) {
      flush();
      segments.push({ offsetSec: parseOffset(m[1]), speakerLabel: m[2].trim(), text: m[3].trim() });
    } else if ((m = l.match(inlineB2))) {
      flush();
      segments.push({ offsetSec: parseOffset(m[2]), speakerLabel: m[1].trim(), text: m[3].trim() });
    } else if ((m = l.match(headerA))) {
      flush();
      cur = { offsetSec: parseOffset(m[1]), speakerLabel: m[2], text: '' };
    } else if (cur) {
      cur.text += (cur.text ? '\n' : '') + l;
    } else {
      errors.push({ line: i + 1, content: l, reason: '話者と時刻が読み取れない行' });
    }
  });
  flush();
  return { segments, errors };
}

function parseSrt(text) {
  const segments = [];
  const errors = [];
  for (const block of text.split(/\n{2,}/)) {
    const ls = block.trim().split('\n');
    if (ls.length < 3) continue;
    const t = ls[1].match(/^(\d{2}:\d{2}:\d{2}[,.]\d{3}) --> /);
    const body = ls.slice(2).join('\n');
    const sp = body.match(/^([^:：]{1,30})[:：]\s*([\s\S]+)$/);
    if (!t || !sp) {
      errors.push({ block: ls[0], reason: 'SRTの時刻または話者が読み取れない' });
      continue;
    }
    segments.push({ offsetSec: parseOffset(t[1]), speakerLabel: sp[1].trim(), text: sp[2].trim() });
  }
  return { segments, errors };
}

/** PLAUD の要約（Markdown/TXT）を箇条書き単位に分ける。要約はAIの生成物として扱う。 */
export function parseSummary(raw) {
  if (!raw) return [];
  return String(raw)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.replace(/^[-*・●]\s*|^\d+[.)．]\s*/, '').trim())
    .filter(Boolean);
}

/**
 * Plaud Developer Platform 用アダプタ（雛形・既定で無効）。
 * パートナー登録・資格情報・利用規約（本人データの取得可否）を確認してから実装を有効にする。
 * ここでは非公式エンドポイントを呼ばないことを明示するため、常にエラーを投げる。
 */
export class PlaudDeveloperPlatformAdapter {
  constructor({ clientId, enabled = false } = {}) {
    this.clientId = clientId;
    this.enabled = enabled;
  }
  async fetchRecording() {
    throw new Error(
      'Plaud Developer Platform 連携は未有効です。公式のパートナー資格情報と利用条件を確認後に実装します。' +
        '現在は PLAUD アプリの公式エクスポート（TXT/SRT・要約）を本人が取り込んでください。'
    );
  }
}
