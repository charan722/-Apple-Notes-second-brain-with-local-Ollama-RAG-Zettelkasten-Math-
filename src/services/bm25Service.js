// bm25Service.js - In-memory BM25 Search Engine & Reciprocal Rank Fusion (RRF)

// Standard English stopwords for light filtering
const STOPWORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and', 'any', 'are', 'aren',
  'as', 'at', 'be', 'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but', 'by',
  'can', 'could', 'did', 'do', 'does', 'doing', 'down', 'during', 'each', 'few', 'for', 'from',
  'further', 'had', 'has', 'have', 'having', 'he', 'her', 'here', 'hers', 'herself', 'him', 'himself',
  'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'itself', 'just', 'me', 'more', 'most',
  'my', 'myself', 'no', 'nor', 'not', 'now', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'our',
  'ours', 'ourselves', 'out', 'over', 'own', 'same', 'she', 'should', 'so', 'some', 'such', 'than',
  'that', 'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they', 'this',
  'those', 'through', 'to', 'too', 'under', 'until', 'up', 'very', 'was', 'we', 'were', 'what', 'when',
  'where', 'which', 'while', 'who', 'whom', 'why', 'with', 'you', 'your', 'yours', 'yourself', 'yourselves'
]);

/**
 * Tokenize string into normalized terms, preserving acronyms and numbers
 */
export function tokenize(text) {
  if (!text || typeof text !== 'string') return [];
  return text
    .toLowerCase()
    .replace(/[^\w\s\-\/]/g, ' ')
    .split(/\s+/)
    .map(t => t.trim())
    .filter(t => t.length > 1 && !STOPWORDS.has(t));
}

/**
 * BM25 Corpus Indexer
 */
export class BM25Index {
  constructor(k1 = 1.2, b = 0.75) {
    this.k1 = k1;
    this.b = b;
    this.documents = []; // array of { id, text, tokens, length, meta }
    this.docFreqs = new Map(); // term -> count of docs containing term
    this.avgDocLength = 0;
    this.totalDocs = 0;
  }

  /**
   * Build index from an array of documents
   * @param {Array<{ id: string, text: string, [key: string]: any }>} docs
   */
  buildIndex(docs) {
    this.documents = [];
    this.docFreqs.clear();
    this.totalDocs = docs.length;

    let totalLength = 0;

    for (const doc of docs) {
      const fullText = `${doc.noteTitle || ''} ${doc.sectionTitle || ''} ${doc.text || ''}`;
      const tokens = tokenize(fullText);
      const tokenCounts = new Map();

      for (const t of tokens) {
        tokenCounts.set(t, (tokenCounts.get(t) || 0) + 1);
      }

      // Unique terms for document frequency (DF)
      for (const t of tokenCounts.keys()) {
        this.docFreqs.set(t, (this.docFreqs.get(t) || 0) + 1);
      }

      const docLength = tokens.length;
      totalLength += docLength;

      this.documents.push({
        id: doc.id,
        rawDoc: doc,
        tokens,
        tokenCounts,
        length: docLength
      });
    }

    this.avgDocLength = this.totalDocs > 0 ? totalLength / this.totalDocs : 1;
  }

  /**
   * Compute IDF for a term
   */
  getIdf(term) {
    const docFreq = this.docFreqs.get(term) || 0;
    if (docFreq === 0) return 0;
    // Standard Lucene / BM25 IDF formula with smoothing
    return Math.log(1 + (this.totalDocs - docFreq + 0.5) / (docFreq + 0.5));
  }

  /**
   * Search index using BM25
   * @param {string} query
   * @param {number} topK
   * @returns {Array<{ id: string, doc: any, score: number, rank: number }>}
   */
  search(query, topK = 10) {
    const queryTokens = tokenize(query);
    if (queryTokens.length === 0 || this.totalDocs === 0) {
      return [];
    }

    const scores = [];

    for (const doc of this.documents) {
      let score = 0.0;
      const { length, tokenCounts } = doc;

      for (const qToken of queryTokens) {
        const tf = tokenCounts.get(qToken) || 0;
        if (tf === 0) continue;

        const idf = this.getIdf(qToken);
        const numerator = tf * (this.k1 + 1);
        const denominator = tf + this.k1 * (1 - this.b + this.b * (length / this.avgDocLength));

        score += idf * (numerator / denominator);
      }

      if (score > 0) {
        scores.push({
          id: doc.id,
          doc: doc.rawDoc,
          score
        });
      }
    }

    // Sort descending by BM25 score
    scores.sort((a, b) => b.score - a.score);

    return scores.slice(0, topK).map((item, index) => ({
      ...item,
      rank: index + 1
    }));
  }
}

/**
 * Reciprocal Rank Fusion (RRF)
 * Combines ranked lists from Vector Search and BM25 Sparse Search
 * Formula: RRF(d) = sum_over_sources( weight_s / (k + rank_s(d)) )
 */
export function reciprocalRankFusion(
  vectorRanked = [],
  bm25Ranked = [],
  k = 60,
  vectorWeight = 0.5,
  bm25Weight = 0.5
) {
  const mergedMap = new Map();

  // Process Vector Ranked List
  vectorRanked.forEach((item, index) => {
    const rank = index + 1;
    const docId = item.id;
    const rrfScore = vectorWeight / (k + rank);

    mergedMap.set(docId, {
      id: docId,
      doc: item.doc || item,
      vectorRank: rank,
      bm25Rank: null,
      vectorScore: item.similarity || 0,
      bm25Score: 0,
      rrfScore: rrfScore
    });
  });

  // Process BM25 Ranked List
  bm25Ranked.forEach((item, index) => {
    const rank = index + 1;
    const docId = item.id;
    const rrfIncrement = bm25Weight / (k + rank);

    if (mergedMap.has(docId)) {
      const existing = mergedMap.get(docId);
      existing.bm25Rank = rank;
      existing.bm25Score = item.score;
      existing.rrfScore += rrfIncrement;
    } else {
      mergedMap.set(docId, {
        id: docId,
        doc: item.doc || item,
        vectorRank: null,
        bm25Rank: rank,
        vectorScore: 0,
        bm25Score: item.score,
        rrfScore: rrfIncrement
      });
    }
  });

  const combined = Array.from(mergedMap.values());
  combined.sort((a, b) => b.rrfScore - a.rrfScore);

  return combined;
}
