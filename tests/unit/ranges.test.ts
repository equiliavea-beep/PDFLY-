import { describe, expect, it } from "vitest";
import { PdfEngineError } from "@pdfly/pdf-engine";
import { parsePageOrder, parsePageRanges } from "@pdfly/pdf-engine";

describe("parsePageRanges", () => {
  it("analyse des plages simples, multiples et trie les doublons", () => {
    expect(parsePageRanges("1-3,5,7-9", 10)).toEqual([1, 2, 3, 5, 7, 8, 9]);
    expect(parsePageRanges("3, 1 ,2, 3", 5)).toEqual([1, 2, 3]);
    expect(parsePageRanges(" 2 - 4 ", 5)).toEqual([2, 3, 4]);
  });

  it("accepte la page unique et la borne exacte", () => {
    expect(parsePageRanges("1", 1)).toEqual([1]);
    expect(parsePageRanges("5", 5)).toEqual([5]);
    expect(parsePageRanges("1,10", 10)).toEqual([1, 10]);
  });

  it("refuse une plage vide, inversée, invalide ou hors document", () => {
    expect(() => parsePageRanges("", 5)).toThrow(PdfEngineError);
    expect(() => parsePageRanges("4-2", 5)).toThrow(/inversée/i);
    expect(() => parsePageRanges("1-6", 5)).toThrow(/n'existe pas/i);
    expect(() => parsePageRanges("0", 5)).toThrow(/commencent à 1/i);
    expect(() => parsePageRanges("abc", 5)).toThrow(/invalide/i);
    expect(() => parsePageRanges("1-", 5)).toThrow(PdfEngineError);
    expect(() => parsePageRanges(",", 5)).toThrow(/Aucune page valide/i);
  });

  it("refuse un document sans page", () => {
    expect(() => parsePageRanges("1", 0)).toThrow(/aucune page/i);
    expect(() => parsePageRanges("1", 2.5)).toThrow(PdfEngineError);
  });

  it("expose un code métier INVALID_RANGE", () => {
    try {
      parsePageRanges("9", 3);
      expect.unreachable("aurait dû lever");
    } catch (error) {
      expect(error).toBeInstanceOf(PdfEngineError);
      expect((error as PdfEngineError).code).toBe("INVALID_RANGE");
    }
  });
});

describe("parsePageOrder", () => {
  it("retourne des index 0-based dans l'ordre demandé", () => {
    expect(parsePageOrder("3,1,2", 3)).toEqual([2, 0, 1]);
    expect(parsePageOrder("2-4,1", 4)).toEqual([1, 2, 3, 0]);
  });

  it("autorise les doublons et les omissions", () => {
    expect(parsePageOrder("1,1,1", 3)).toEqual([0, 0, 0]);
    expect(parsePageOrder("4", 4)).toEqual([3]);
  });

  it("refuse un ordre invalide", () => {
    expect(() => parsePageOrder("", 3)).toThrow(PdfEngineError);
    expect(() => parsePageOrder("1,5", 3)).toThrow(/n'existe pas/i);
    expect(() => parsePageOrder("3-1", 3)).toThrow(/inversée/i);
    expect(() => parsePageOrder("x", 3)).toThrow(/invalide/i);
  });
});
