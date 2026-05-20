import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const KNOWLEDGE_DIR = path.join(__dirname, '..', 'knowledge');

const KB_FILES = {
  food_safety: 'food_safety.json',
  nutrition_basics: 'nutrition_basics.json',
  disease_diet: 'disease_diet.json',
  user_risk_rules: 'user_risk_rules.json',
  rag_security_rules: 'rag_security_rules.json',
};

let knowledgeBase = null;

function buildInvertedIndex(entries) {
  const index = {};
  for (const entry of entries) {
    const allText = entry.content + ' ' + (entry.tags || []).join(' ');
    const tokens = tokenize(allText);
    for (const token of tokens) {
      if (!index[token]) index[token] = new Set();
      index[token].add(entry.id);
    }
  }
  return index;
}

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[，。、；：！？（）【】「」《》""''\-\/\\,.!?:;()\[\]{}<>"'`~@#$%^&*+=|]/g, ' ')
    .split(/\s+/)
    .filter(t => t.length >= 1);
}

function computeBM25Score(entry, queryTokens, docCount, index) {
  const k1 = 1.5;
  const b = 0.75;
  const entryText = entry.content + ' ' + ((entry.tags || []).join(' '));
  const docTokens = tokenize(entryText);
  const docLength = docTokens.length;

  const avgDocLength = docCount > 0 ? index._totalTokens / docCount : docLength || 1;

  let score = 0;
  for (const token of queryTokens) {
    if (!index[token]) continue;
    const df = index[token].size;
    const idf = Math.log(1 + (docCount - df + 0.5) / (df + 0.5));
    const tf = docTokens.filter(t => t === token).length;
    const numerator = tf * (k1 + 1);
    const denominator = tf + k1 * (1 - b + b * (docLength / avgDocLength));
    score += idf * (numerator / denominator);
  }

  const tagBoost = queryTokens.reduce((sum, qt) => {
    return sum + ((entry.tags || []).filter(tag => tag.toLowerCase().includes(qt) || qt.includes(tag.toLowerCase())).length * 1.5);
  }, 0);

  const exactBoost = queryTokens.reduce((sum, qt) => {
    return sum + (entry.content.toLowerCase().includes(qt) ? 1.0 : 0);
  }, 0);

  return score + tagBoost + exactBoost * 0.5;
}

function loadKnowledgeBase() {
  if (knowledgeBase) return knowledgeBase;

  const loaded = {};
  let totalEntries = 0;
  let index = {};
  let _totalTokens = 0;

  for (const [name, fileName] of Object.entries(KB_FILES)) {
    const filePath = path.join(KNOWLEDGE_DIR, fileName);
    try {
      if (!fs.existsSync(filePath)) {
        console.warn(`[ragLoader] 知识库文件不存在: ${fileName}`);
        loaded[name] = [];
        continue;
      }
      const raw = fs.readFileSync(filePath, 'utf-8');
      const entries = JSON.parse(raw);
      loaded[name] = Array.isArray(entries) ? entries : [];
      totalEntries += loaded[name].length;

      for (const entry of loaded[name]) {
        const allText = entry.content + ' ' + (entry.tags || []).join(' ');
        const tokens = tokenize(allText);
        _totalTokens += tokens.length;
        for (const token of tokens) {
          if (!index[token]) index[token] = new Set();
          index[token].add(entry.id);
        }
      }

      console.log(`[ragLoader] 已加载: ${fileName} (${loaded[name].length} 条)`);
    } catch (error) {
      console.error(`[ragLoader] 加载失败 ${fileName}:`, error.message);
      loaded[name] = [];
    }
  }

  index._totalTokens = _totalTokens;

  knowledgeBase = {
    loaded,
    index,
    totalEntries,
    kbNames: Object.keys(KB_FILES),
  };

  console.log(`[ragLoader] 知识库初始化完成，共 ${totalEntries} 条知识，倒排索引已构建`);
  return knowledgeBase;
}

function searchKnowledge(query, topK = 5) {
  const kb = getKnowledgeBase();
  if (!kb || kb.totalEntries === 0) return [];

  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];

  const allEntries = [];
  for (const [kbName, entries] of Object.entries(kb.loaded)) {
    for (const entry of entries) {
      allEntries.push({ kbName, ...entry });
    }
  }

  const scored = allEntries.map(entry => ({
    ...entry,
    score: computeBM25Score(entry, queryTokens, allEntries.length, kb.index),
  }));

  const filtered = scored.filter(e => e.score > 0);
  filtered.sort((a, b) => b.score - a.score);

  const results = [];
  const seenIds = new Set();
  for (const entry of filtered) {
    if (seenIds.has(entry.id)) continue;
    seenIds.add(entry.id);
    results.push(entry);
    if (results.length >= topK) break;
  }

  return results;
}

function getKnowledgeBase() {
  return knowledgeBase;
}

function isInitialized() {
  return knowledgeBase !== null;
}

function getKnowledgeSummary() {
  if (!knowledgeBase) return null;
  const summary = {};
  for (const [name, entries] of Object.entries(knowledgeBase.loaded)) {
    summary[name] = entries.length;
  }
  summary.totalEntries = knowledgeBase.totalEntries;
  return summary;
}

export { loadKnowledgeBase, searchKnowledge, getKnowledgeBase, isInitialized, getKnowledgeSummary, tokenize };