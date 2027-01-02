export type HadithNarration = {
  id: string;
  number_in_collection: number;
  /** رقم الطبعة العربية كما ورد في المصدر (نص حر مثل "8.01") أو null عند غيابه. */
  arabicnumber: string | null;
  book: number | null;
  text_arabic: string;
  narrator: string;
  grading_text: string;
  grading_source?: string;
  reference_url?: string;
};

export type HadithAsset = {
  collection: string;
  title: string;
  author: string;
  source?: string;
  sourceUrl?: string;
  license?: string;
  rightsStatus?: string;
  attribution?: string;
  limitations?: string[];
  counts: {
    hadiths: number;
    books: number;
    sourceHadiths: number;
    omittedEmptyText: number;
    correctedBooks?: number;
  };
  sections: Record<string, string>;
  bookTitlesAr: Record<string, string>;
  hadiths: HadithNarration[];
};
