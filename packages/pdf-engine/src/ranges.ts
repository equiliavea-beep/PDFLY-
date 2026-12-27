import { PdfEngineError } from "./errors";

const MAX_PAGES = 10000;

/**
 * Analyse une plage de pages "1-3,5,7-9" et retourne des numéros de page
 * uniques, triés et validés par rapport au nombre de pages du document.
 */
export function parsePageRanges(input: string, pageCount: number): number[] {
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    throw new PdfEngineError("INVALID_PDF", "Le document ne contient aucune page.");
  }
  const raw = String(input ?? "").trim();
  if (!raw) throw new PdfEngineError("INVALID_RANGE", "Aucune page valide sélectionnée.");
  const pages = new Set<number>();
  for (const part of raw.split(",")) {
    const token = part.trim();
    if (!token) continue;
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(token);
    if (!m) throw new PdfEngineError("INVALID_RANGE", `Plage de pages invalide : « ${token} ».`);
    const start = Number(m[1]);
    const end = m[2] ? Number(m[2]) : start;
    if (start < 1 || end < 1) {
      throw new PdfEngineError("INVALID_RANGE", "Les numéros de page commencent à 1.");
    }
    if (start > end) {
      throw new PdfEngineError("INVALID_RANGE", `Plage inversée : « ${token} ».`);
    }
    if (end > pageCount) {
      throw new PdfEngineError("INVALID_RANGE", `La page ${end} n'existe pas (le document contient ${pageCount} pages).`);
    }
    if (end - start + 1 > MAX_PAGES) {
      throw new PdfEngineError("TOO_MANY_PAGES", "Plage de pages trop grande.");
    }
    for (let p = start; p <= end; p++) pages.add(p);
  }
  if (pages.size === 0) throw new PdfEngineError("INVALID_RANGE", "Aucune page valide sélectionnée.");
  return Array.from(pages).sort((a, b) => a - b);
}

/**
 * Analyse un ordre de pages "3,1,2" ou "2-4,1" (les doublons sont autorisés,
 * les omissions suppriment les pages non citées). Retourne des index 0-based.
 */
export function parsePageOrder(input: string, pageCount: number): number[] {
  if (!Number.isInteger(pageCount) || pageCount < 1) {
    throw new PdfEngineError("INVALID_PDF", "Le document ne contient aucune page.");
  }
  const raw = String(input ?? "").trim();
  if (!raw) throw new PdfEngineError("INVALID_RANGE", "Indiquez l'ordre des pages (ex. 3,1,2).");
  const order: number[] = [];
  for (const part of raw.split(",")) {
    const token = part.trim();
    if (!token) continue;
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(token);
    if (!m) throw new PdfEngineError("INVALID_RANGE", `Plage de pages invalide : « ${token} ».`);
    const start = Number(m[1]);
    const end = m[2] ? Number(m[2]) : start;
    if (start < 1 || end < 1) throw new PdfEngineError("INVALID_RANGE", "Les numéros de page commencent à 1.");
    if (start > end) throw new PdfEngineError("INVALID_RANGE", `Plage inversée : « ${token} ».`);
    if (end > pageCount) {
      throw new PdfEngineError("INVALID_RANGE", `La page ${end} n'existe pas (le document contient ${pageCount} pages).`);
    }
    for (let p = start; p <= end; p++) {
      order.push(p - 1);
      if (order.length > MAX_PAGES) throw new PdfEngineError("TOO_MANY_PAGES", "Trop de pages demandées.");
    }
  }
  if (order.length === 0) throw new PdfEngineError("INVALID_RANGE", "Aucune page valide sélectionnée.");
  return order;
}
