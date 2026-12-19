// Registre des ouvrages lisibles dans la liseuse. Un ouvrage = un corpus structure en
// pages numérotées, groupées en sections. Jawāhir al-Maʿānī est le premier ; tout texte
// validé (poésie, manuscrits numérisés) rejoindra ce registre avec le même contrat.

export type WorkPassage = {
  ar: string
  fr: string
  tr?: string
}

export type WorkPage = {
  page: number
  section: string
  fr: string
  ar: string
  passages?: WorkPassage[]
  passagesMethod?: string
  translitMethod?: string
}

export type WorkIndexEntry = {
  page: number
  section: string
  chars: number
  hasAr: boolean
}

export type WorkMeta = {
  work: string
  workAr: string
  author: string
  translator: string
  pages: number
  sections: string[]
}

export type WorkNotices = {
  index?: Partial<Record<'fr' | 'ar' | 'en', string>>
  passage?: Partial<Record<'fr' | 'ar' | 'en', string>>
  translator?: Partial<Record<'fr' | 'ar' | 'en', string>>
}

export type WorkDef = {
  slug: string
  meta: WorkMeta
  notices?: WorkNotices
  loadIndex: () => Promise<{ meta: WorkMeta; pages: WorkIndexEntry[] }>
  loadPage: (n: number) => Promise<WorkPage | null>
}

export const works: Record<string, WorkDef> = {
  'jawahir-al-maani': {
    slug: 'jawahir-al-maani',
    meta: {
      work: 'Jawāhir al-Maʿānī',
      workAr: 'جواهر المعاني',
      author: 'Sidi Ali Harazem Berrada',
      translator: 'Abdelaziz Benabdellah',
      pages: 155,
      sections: [],
    },
    loadIndex: async () => (await import('@/content/jawahir/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/jawahir/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
  'dua-khatm-al-quran': {
    slug: 'dua-khatm-al-quran',
    meta: {
      work: 'Duʿāʾ khatm al-Qurʾān',
      workAr: 'دعاء ختم القرآن',
      author: 'Cheikh Ibrâhîm Niass',
      translator: 'automatique (non relue)',
      pages: 2,
      sections: ['Duʿāʾ khatm al-Qurʾān'],
    },
    notices: {
      index: {
        fr: 'Le texte arabe vocalisé est issu d’une reconnaissance optique relue sur l’image source, en attente de validation par la Jamah. La traduction française est automatique et non relue — simple aide de lecture, l’arabe fait référence.',
        ar: 'النص العربي المشكول مستخرج بالتعرف الضوئي ومراجع على الصورة الأصلية، في انتظار اعتماد الجماعة. الترجمة الفرنسية آلية غير مراجعة — مجرد عون على القراءة، والعربية هي المرجع.',
        en: 'The vocalized Arabic text comes from optical character recognition reviewed against the source image, pending Jamah validation. The French translation is automatic and unreviewed — a reading aid only; the Arabic is the reference.',
      },
      passage: {
        fr: 'Texte arabe OCR relu sur image, en attente de validation Jamah · traduction française automatique non relue · translittération automatique à vérifier',
        ar: 'النص العربي مراجع على الصورة في انتظار اعتماد الجماعة · الترجمة آلية غير مراجعة · التحويل الصوتي آلي يحتاج تحققًا',
        en: 'Arabic OCR reviewed against image, pending Jamah validation · automatic unreviewed French translation · automatic transliteration to verify',
      },
      translator: {
        fr: 'traduction',
        ar: 'الترجمة',
        en: 'translation',
      },
    },
    loadIndex: async () => (await import('@/content/dua-khatm-al-quran/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/dua-khatm-al-quran/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
  'dua-al-wazifa': {
    slug: 'dua-al-wazifa',
    meta: {
      work: 'Duʿāʾ al-waẓīfa',
      workAr: 'دعاء الوظيفة',
      author: 'Cheikh Ibrâhîm Niass',
      translator: 'automatique (non relue)',
      pages: 2,
      sections: ['Duʿāʾ al-waẓīfa'],
    },
    notices: {
      index: {
        fr: 'Le texte arabe vocalisé est issu d’une reconnaissance optique relue sur l’image source, en attente de validation par la Jamah. La traduction française est automatique et non relue — simple aide de lecture, l’arabe fait référence.',
        ar: 'النص العربي المشكول مستخرج بالتعرف الضوئي ومراجع على الصورة الأصلية، في انتظار اعتماد الجماعة. الترجمة الفرنسية آلية غير مراجعة — مجرد عون على القراءة، والعربية هي المرجع.',
        en: 'The vocalized Arabic text comes from optical character recognition reviewed against the source image, pending Jamah validation. The French translation is automatic and unreviewed — a reading aid only; the Arabic is the reference.',
      },
      passage: {
        fr: 'Texte arabe OCR relu sur image, en attente de validation Jamah · traduction française automatique non relue · translittération automatique à vérifier',
        ar: 'النص العربي مراجع على الصورة في انتظار اعتماد الجماعة · الترجمة آلية غير مراجعة · التحويل الصوتي آلي يحتاج تحققًا',
        en: 'Arabic OCR reviewed against image, pending Jamah validation · automatic unreviewed French translation · automatic transliteration to verify',
      },
      translator: {
        fr: 'traduction',
        ar: 'الترجمة',
        en: 'translation',
      },
    },
    loadIndex: async () => (await import('@/content/dua-al-wazifa/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/dua-al-wazifa/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
  'laylatoul-katmiya': {
    slug: 'laylatoul-katmiya',
    meta: {
      work: 'Laylatoul Katmiya',
      workAr: 'ليلة الكتمية',
      author: 'famille de Thierno Hassane Dème',
      translator: 'automatique (non relue)',
      pages: 5,
      sections: ['Laylatoul Katmiya'],
    },
    notices: {
      index: {
        fr: 'Document français de la communauté (histoire de la nuit de la Katmiya et de Thierno Hassane Dème), extraction native du texte. La traduction arabe est automatique et non relue — simple aide de lecture, le français fait référence.',
        ar: 'وثيقة فرنسية من الجماعة (قصة ليلة الكتمية وتيرنو حسان ديم)، نص مستخرج آلياً. الترجمة العربية آلية غير مراجعة — مجرد عون على القراءة، والفرنسية هي المرجع.',
        en: 'French community document (story of the Katmiya night and Thierno Hassane Dème), natively extracted text. The Arabic translation is automatic and unreviewed — a reading aid only; the French is the reference.',
      },
      passage: {
        fr: 'Texte français source (extraction native) · traduction arabe automatique non relue',
        ar: 'النص الفرنسي الأصلي · الترجمة العربية آلية غير مراجعة',
        en: 'French source text (native extraction) · automatic unreviewed Arabic translation',
      },
    },
    loadIndex: async () => (await import('@/content/laylatoul-katmiya/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/laylatoul-katmiya/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
}

export function getWork(slug: string): WorkDef | null {
  return works[slug] ?? null
}
