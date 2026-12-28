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
  // false = masqué par défaut — la visibilité effective peut être surchargée dans Directus
  // (fusion dans src/lib/works-visibility.ts) ; contenu conservé dans tous les cas.
  published?: boolean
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
      translator: 'Pr. Abdelaziz Benabdallah (OCR en cours de relecture)',
      pages: 155,
      sections: [],
    },
    notices: {
      index: {
        fr: 'Extraits des Jawahir al-Maʿânî dans la traduction du Pr. Abdelaziz Benabdallah — édition établie sur le manuscrit collationné par Cheikh Ibrâhîm Niass. Texte issu de reconnaissance optique en cours de relecture : l’appariement arabe/français suit la mise en page et reste à valider. Les dernières pages utilisent provisoirement une extraction plus ancienne, en cours de remplacement.',
        ar: 'مقتطفات من جواهر المعاني بترجمة الأستاذ عبد العزيز بن عبد الله — طبعة اعتمدت مخطوطاً قابله الشيخ إبراهيم نياس. النص مستخرج ضوئياً وقيد المراجعة: مطابقة العربية بالفرنسية تتبع تخطيط الصفحة وتحتاج إلى اعتماد. الصفحات الأخيرة تستخدم مؤقتاً استخراجاً أقدم قيد الاستبدال.',
        en: 'Extracts from Jawahir al-Maʿânî in Pr. Abdelaziz Benabdallah’s translation — edition based on the manuscript collated by Cheikh Ibrâhîm Niass. Machine-read text under review: the Arabic/French pairing follows the page layout and awaits validation. The last pages temporarily use an older extraction, being replaced.',
      },
      passage: {
        fr: 'OCR bilingue en cours de relecture · appariement arabe/français par mise en page, à valider · translittération automatique',
        ar: 'نص مستخرج ضوئياً قيد المراجعة · المطابقة حسب تخطيط الصفحة تحتاج اعتماداً · التحويل الصوتي آلي',
        en: 'Bilingual OCR under review · layout-based pairing to validate · automatic transliteration',
      },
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
  'baye-afrique': {
    slug: 'baye-afrique',
    meta: {
      work: 'L’Afrique aux Africains',
      workAr: 'إفريقيا للأفريقيين',
      author: 'Cheikh Ibrâhîm Niass',
      translator: 'automatique (non relue)',
      pages: 4,
      sections: ['L’Afrique aux Africains'],
    },
    notices: {
      index: {
        fr: 'La lettre ouverte de Cheikh Ibrâhîm Niass à Mgr Lefebvre (1959), dans une version française diffusée par la communauté. La traduction arabe de la couche de lecture est automatique et non relue — le texte arabe original de la lettre sera publié séparément.',
        ar: 'الرسالة المفتوحة للشيخ إبراهيم نياس إلى المونسنيور لوفيفر (1959) في صياغة فرنسية نشرتها الجماعة. الترجمة العربية لطبقة القراءة آلية غير مراجعة — وستُنشر العربية الأصلية للرسالة منفصلة.',
        en: 'Cheikh Ibrâhîm Niass’s open letter to Bishop Lefebvre (1959), in a French version circulated by the community. The Arabic reading layer is automatic and unreviewed — the letter’s original Arabic will be published separately.',
      },
      passage: {
        fr: 'Texte français source (extraction native) · traduction arabe automatique non relue',
        ar: 'النص الفرنسي الأصلي · الترجمة العربية آلية غير مراجعة',
        en: 'French source text (native extraction) · automatic unreviewed Arabic translation',
      },
    },
    loadIndex: async () => (await import('@/content/baye-afrique/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/baye-afrique/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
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
  'diwan2-iksir': {
    slug: 'diwan2-iksir',
    meta: {
      work: 'Iksîr as-Saʿâdât — Dîwân 2',
      workAr: 'إكسير السعادات في مدح سيد السادات',
      author: 'Cheikh Ibrâhîm Niass',
      translator: 'traduction communautaire officielle',
      pages: 32,
      sections: [],
    },
    notices: {
      index: {
        fr: 'Deuxième recueil des Dawâwîn as-Sitta de Cheikh Ibrâhîm Niass — l’élixir des félicités dans la louange du maître des maîtres. Texte arabe vocalisé vérifié, un poème par page, vers par vers, avec la traduction française communautaire officielle et la translittération — issues de l’application officielle « ad-Dawâwîn as-Sitt ».',
        ar: 'الديوان الثاني من دواوين الستة للشيخ إبراهيم نياس — إكسير السعادات في مدح سيد السادات. نص عربي مضبوط موثق، قصيدة في كل صفحة، بيتاً بيتاً، مع الترجمة الفرنسية الرسمية للجماعة والنقل الصوتي — من تطبيق «الدواوين الست» الرسمي.',
        en: 'The second diwan of Cheikh Ibrâhîm Niass’s Dawâwîn as-Sitta — the elixir of felicities in praise of the master of masters. Verified vocalized Arabic text, one poem per page, verse by verse, with the official community French translation and transliteration — from the official “ad-Dawâwîn as-Sitt” app.',
      },
      passage: {
        fr: 'texte vérifié · traduction française communautaire officielle · translittération communautaire',
        ar: 'نص موثق · ترجمة فرنسية رسمية · نقل صوتي معتمد',
        en: 'verified text · official community French translation · community transliteration',
      },
    },
    loadIndex: async () => (await import('@/content/diwan2-iksir/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/diwan2-iksir/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
  'diwan3-salwat': {
    slug: 'diwan3-salwat',
    meta: {
      work: 'Salwat ash-Shujūn — Dîwân 3',
      workAr: 'سلوة الشجون في مدح النبي المأمون',
      author: 'Cheikh Ibrâhîm Niass',
      translator: 'traduction communautaire officielle',
      pages: 37,
      sections: [],
    },
    notices: {
      index: {
        fr: 'Troisième recueil des Dawâwîn as-Sitta — la consolation du chagrin, dans la louange du Prophète digne de confiance. Texte arabe vocalisé vérifié, un poème par page, vers par vers, avec la traduction française communautaire officielle et la translittération — issues de l’application officielle « ad-Dawâwîn as-Sitt ».',
        ar: 'الديوان الثالث من دواوين الستة — سلوة الشجون في مدح النبي المأمون. نص عربي مضبوط موثق، قصيدة في كل صفحة، بيتاً بيتاً، مع الترجمة الفرنسية الرسمية للجماعة والنقل الصوتي — من تطبيق «الدواوين الست» الرسمي.',
        en: 'The third diwan — the consolation of sorrow, in praise of the trustworthy Prophet. Verified vocalized Arabic text, one poem per page, verse by verse, with the official community French translation and transliteration — from the official “ad-Dawâwîn as-Sitt” app.',
      },
      passage: {
        fr: 'texte vérifié · traduction française communautaire officielle · translittération communautaire',
        ar: 'نص موثق · ترجمة فرنسية رسمية · نقل صوتي معتمد',
        en: 'verified text · official community French translation · community transliteration',
      },
    },
    loadIndex: async () => (await import('@/content/diwan3-salwat/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/diwan3-salwat/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
  'diwan4-awthaq': {
    slug: 'diwan4-awthaq',
    meta: {
      work: 'Awthaq al-ʿUrā — Dîwân 4',
      workAr: 'أوثق العرى في مدح سيد الورى',
      author: 'Cheikh Ibrâhîm Niass',
      translator: 'traduction française non relue',
      pages: 29,
      sections: [],
    },
    notices: {
      index: {
        fr: 'Quatrième recueil des Dawâwîn as-Sitta — la plus solide des attaches, dans la louange du maître des humains. Texte arabe vocalisé vérifié, un poème par page, vers par vers, avec la translittération — issus de l’application officielle « ad-Dawâwîn as-Sitt ». Traduction française quasi intégrale — non relue pour l’instant, quelques vers rares demeurent vacants lorsque le sens reste incertain.',
        ar: 'الديوان الرابع من دواوين الستة — أوثق العرى في مدح سيد الورى. نص عربي مضبوط موثق، قصيدة في كل صفحة، بيتاً بيتاً، مع النقل الصوتي — من تطبيق «الدواوين الست» الرسمي. الترجمة الفرنسية شبه كاملة — غير مراجعة حالياً، وبعض الأبيات النادرة تبقى فارغة حين يبقى المعنى غير مؤكد.',
        en: 'The fourth diwan — the firmest handhold, in praise of the master of mankind. Verified vocalized Arabic text, one poem per page, verse by verse, with transliteration — from the official “ad-Dawâwîn as-Sitt” app. The French translation is nearly complete — unreviewed for now; a few rare verses remain blank where the meaning is uncertain.',
      },
      passage: {
        fr: 'texte vérifié · traduction française non relue · translittération communautaire',
        ar: 'نص موثق · ترجمة فرنسية غير مراجعة · نقل صوتي معتمد',
        en: 'verified text · unreviewed French translation · community transliteration',
      },
    },
    loadIndex: async () => (await import('@/content/diwan4-awthaq/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/diwan4-awthaq/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },

  'diwan1-taysir': {
    slug: 'diwan1-taysir',
    meta: {
      work: 'Taysîr al-Wusûl — Dîwân 1',
      workAr: 'تيسير الوصول إلى حضرة الرسول',
      author: 'Cheikh Ibrâhîm Niass',
      translator: 'traduction communautaire officielle',
      pages: 28,
      sections: [],
    },
    notices: {
      index: {
        fr: 'Premier recueil des Dawâwîn as-Sitta de Cheikh Ibrâhîm Niass — la facilitation de l’accès à la presence du Messager. Texte arabe vocalisé vérifié, un poème par page, vers par vers, avec la traduction française communautaire officielle et la translittération — issues de l’application officielle « ad-Dawâwîn as-Sitt ».',
        ar: 'الديوان الأول من دواوين الستة للشيخ إبراهيم نياس — تيسير الوصول إلى حضرة الرسول. نص عربي مضبوط موثق، قصيدة في كل صفحة، بيتاً بيتاً، مع الترجمة الفرنسية الرسمية للجماعة والنقل الصوتي — من تطبيق «الدواوين الست» الرسمي.',
        en: 'The first diwan — the facilitation of access to the presence of the Messenger. Verified vocalized Arabic text, one poem per page, verse by verse, with the official community French translation and transliteration — from the official “ad-Dawâwîn as-Sitt” app.',
      },
      passage: {
        fr: 'texte vérifié · traduction française communautaire officielle · translittération communautaire',
        ar: 'نص موثق · ترجمة فرنسية رسمية · نقل صوتي معتمد',
        en: 'verified text · official community French translation · community transliteration',
      },
    },
    loadIndex: async () => (await import('@/content/diwan1-taysir/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/diwan1-taysir/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
  'diwan5-shifa': {
    slug: 'diwan5-shifa',
    meta: {
      work: 'Shifâ al-Asqâm — Dîwân 5',
      workAr: 'شفاء الأسقام في مدح خير الأنام',
      author: 'Cheikh Ibrâhîm Niass',
      translator: 'traduction française non relue',
      pages: 30,
      sections: [],
    },
    notices: {
      index: {
        fr: 'Cinquième recueil des Dawâwîn as-Sitta — la guérison des maux, dans la louange de la meilleure des créatures. Texte arabe vocalisé vérifié, un poème par page, vers par vers, avec la translittération — issus de l’application officielle « ad-Dawâwîn as-Sitt ». Traduction française quasi intégrale — non relue pour l’instant, quelques vers rares demeurent vacants lorsque le sens reste incertain.',
        ar: 'الديوان الخامس من دواوين الستة — شفاء الأسقام في مدح خير الأنام. نص عربي مضبوط موثق، قصيدة في كل صفحة، بيتاً بيتاً، مع النقل الصوتي — من تطبيق «الدواوين الست» الرسمي. الترجمة الفرنسية شبه كاملة — غير مراجعة حالياً، وبعض الأبيات النادرة تبقى فارغة حين يبقى المعنى غير مؤكد.',
        en: 'The fifth diwan — the healing of sicknesses, in praise of the best of mankind. Verified vocalized Arabic text, one poem per page, verse by verse, with transliteration — from the official “ad-Dawâwîn as-Sitt” app. The French translation is nearly complete — unreviewed for now; a few rare verses remain blank where the meaning is uncertain.',
      },
      passage: {
        fr: 'texte vérifié · traduction française non relue · translittération communautaire',
        ar: 'نص موثق · ترجمة فرنسية غير مراجعة · نقل صوتي معتمد',
        en: 'verified text · unreviewed French translation · community transliteration',
      },
    },
    loadIndex: async () => (await import('@/content/diwan5-shifa/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/diwan5-shifa/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
  'diwan6-manasik': {
    slug: 'diwan6-manasik',
    meta: {
      work: 'Manâsik Ahl al-Widâd — Dîwân 6',
      workAr: 'مناسك أهل الوداد في مدح خير العباد',
      author: 'Cheikh Ibrâhîm Niass',
      translator: 'traduction française non relue',
      pages: 29,
      sections: [],
    },
    notices: {
      index: {
        fr: 'Sixième recueil des Dawâwîn as-Sitta — les rites des gens d’amour, dans la louange du meilleur des serviteurs. Texte arabe vocalisé vérifié, un poème par page, vers par vers, avec la translittération — issus de l’application officielle « ad-Dawâwîn as-Sitt ». Traduction française quasi intégrale — non relue pour l’instant, quelques vers rares demeurent vacants lorsque le sens reste incertain.',
        ar: 'الديوان السادس من دواوين الستة — مناسك أهل الوداد في مدح خير العباد. نص عربي مضبوط موثق، قصيدة في كل صفحة، بيتاً بيتاً، مع النقل الصوتي — من تطبيق «الدواوين الست» الرسمي. الترجمة الفرنسية شبه كاملة — غير مراجعة حالياً، وبعض الأبيات النادرة تبقى فارغة حين يبقى المعنى غير مؤكد.',
        en: 'The sixth diwan — the rites of the people of love, in praise of the best of servants. Verified vocalized Arabic text, one poem per page, verse by verse, with transliteration — from the official “ad-Dawâwîn as-Sitt” app. The French translation is nearly complete — unreviewed for now; a few rare verses remain blank where the meaning is uncertain.',
      },
      passage: {
        fr: 'texte vérifié · traduction française non relue · translittération communautaire',
        ar: 'نص موثق · ترجمة فرنسية غير مراجعة · نقل صوتي معتمد',
        en: 'verified text · unreviewed French translation · community transliteration',
      },
    },
    loadIndex: async () => (await import('@/content/diwan6-manasik/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/diwan6-manasik/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
  'kanz-al-arifin': {
    slug: 'kanz-al-arifin',
    meta: {
      work: 'Kanz al-ʿÂrifîn',
      workAr: 'كنز العارفين في مدح سيد الأولين والآخرين',
      author: 'Cheikh Ibrâhîm Niass',
      translator: 'traduction française non relue',
      pages: 16,
      sections: [],
    },
    notices: {
      index: {
        fr: 'Recueil additionnel des Dawâwîn — le trésor des connaissants, dans la louange du maître des premiers et des derniers. Texte arabe vocalisé vérifié, un poème par page, vers par vers, avec la translittération — issus de l’application officielle « ad-Dawâwîn as-Sitt ». Traduction française quasi intégrale — non relue pour l’instant, quelques vers rares demeurent vacants lorsque le sens reste incertain.',
        ar: 'ديوان إضافي — كنز العارفين في مدح سيد الأولين والآخرين. نص عربي مضبوط موثق، قصيدة في كل صفحة، بيتاً بيتاً، مع النقل الصوتي — من تطبيق «الدواوين الست» الرسمي. الترجمة الفرنسية شبه كاملة — غير مراجعة حالياً، وبعض الأبيات النادرة تبقى فارغة حين يبقى المعنى غير مؤكد.',
        en: 'Additional collection — the treasure of the knowers, in praise of the master of the first and the last. Verified vocalized Arabic text, one poem per page, verse by verse, with transliteration — from the official “ad-Dawâwîn as-Sitt” app. The French translation is nearly complete — unreviewed for now; a few rare verses remain blank where the meaning is uncertain.',
      },
      passage: {
        fr: 'texte vérifié · traduction française non relue · translittération communautaire',
        ar: 'نص موثق · ترجمة فرنسية غير مراجعة · نقل صوتي معتمد',
        en: 'verified text · unreviewed French translation · community transliteration',
      },
    },
    loadIndex: async () => (await import('@/content/kanz-al-arifin/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/kanz-al-arifin/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
  'nur-al-haqq': {
    slug: 'nur-al-haqq',
    meta: {
      work: 'Nûr al-Haqq',
      workAr: 'نور الحق في مدح الذي جاء بالصدق',
      author: 'Cheikh Ibrâhîm Niass',
      translator: 'traduction française non relue',
      pages: 28,
      sections: [],
    },
    notices: {
      index: {
        fr: 'Recueil additionnel des Dawâwîn — la lumière de la Vérité, dans la louange de celui qui est venu avec la sincérité. Texte arabe vocalisé vérifié, un poème par page, vers par vers, avec la translittération — issus de l’application officielle « ad-Dawâwîn as-Sitt ». Traduction française quasi intégrale — non relue pour l’instant, quelques vers rares demeurent vacants lorsque le sens reste incertain.',
        ar: 'ديوان إضافي — نور الحق في مدح الذي جاء بالصدق. نص عربي مضبوط موثق، قصيدة في كل صفحة، بيتاً بيتاً، مع النقل الصوتي — من تطبيق «الدواوين الست» الرسمي. الترجمة الفرنسية شبه كاملة — غير مراجعة حالياً، وبعض الأبيات النادرة تبقى فارغة حين يبقى المعنى غير مؤكد.',
        en: 'Additional collection — the light of Truth, in praise of the one who came with sincerity. Verified vocalized Arabic text, one poem per page, verse by verse, with transliteration — from the official “ad-Dawâwîn as-Sitt” app. The French translation is nearly complete — unreviewed for now; a few rare verses remain blank where the meaning is uncertain.',
      },
      passage: {
        fr: 'texte vérifié · traduction française non relue · translittération communautaire',
        ar: 'نص موثق · ترجمة فرنسية غير مراجعة · نقل صوتي معتمد',
        en: 'verified text · unreviewed French translation · community transliteration',
      },
    },
    loadIndex: async () => (await import('@/content/nur-al-haqq/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/nur-al-haqq/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
  'sayr-al-qalb': {
    slug: 'sayr-al-qalb',
    meta: {
      work: 'Sayr al-Qalb',
      workAr: 'سير القلب بمدح المصطفى الحب إلى حضرة الرب',
      author: 'Cheikh Ibrâhîm Niass',
      translator: 'traduction française non relue',
      pages: 25,
      sections: [],
    },
    notices: {
      index: {
        fr: 'Recueil additionnel des Dawâwîn — le voyage du cœur, par la louange de l’Élu, de l’amour vers la présence du Seigneur. Texte arabe vocalisé vérifié, un poème par page, vers par vers, avec la translittération — issus de l’application officielle « ad-Dawâwîn as-Sitt ». Traduction française intégrale — non relue pour l’instant, corrigible vers par vers.',
        ar: 'ديوان إضافي — سير القلب بمدح المصطفى الحب إلى حضرة الرب. نص عربي مضبوط موثق، قصيدة في كل صفحة، بيتاً بيتاً، مع النقل الصوتي — من تطبيق «الدواوين الست» الرسمي. الترجمة الفرنسية كاملة — غير مراجعة حالياً، قابلة للتصحيح بيتاً بيتاً.',
        en: 'Additional collection — the journey of the heart, through praise of the Chosen One, in love, to the presence of the Lord. Verified vocalized Arabic text, one poem par page, verse by verse, with transliteration — from the official “ad-Dawâwîn as-Sitt” app. The French translation is complete — unreviewed for now, correctable verse by verse.',
      },
      passage: {
        fr: 'texte vérifié · traduction française non relue · translittération communautaire',
        ar: 'نص موثق · ترجمة فرنسية غير مراجعة · نقل صوتي معتمد',
        en: 'verified text · unreviewed French translation · community transliteration',
      },
    },
    loadIndex: async () => (await import('@/content/sayr-al-qalb/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/sayr-al-qalb/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
  'ruh-al-adab': {
    slug: 'ruh-al-adab',
    meta: {
      work: 'Rūḥ al-Adab',
      workAr: 'روح الأدب',
      author: 'Cheikh Ibrâhîm Niass',
      translator: 'traduction française communautaire',
      pages: 12,
      sections: [],
    },
    notices: {
      index: {
        fr: 'Qasida de conseils spirituels composée par le jeune Cheikh Ibrâhîm Niass vers 1342H (~1924) — « l’esprit du bon comportement », 108 vers réunissant sagesse et éducation, selon son propre colophon. Édition de travail : le texte arabe est une reconstruction vers par vers à partir d’un scan communautaire, recoupée par l’édition wolof mot à mot et par la traduction française communautaire alignée — relecture par la Jamah requise avant validation définitive.',
        ar: 'قصيدة روح الأدب للشيخ إبراهيم نياس، نظمها في شبابه نحو سنة 1342هـ — مائة وثمانية أبيات في الحكمة والأدب كما ذكر في خاتمتها. طبعة عمل: النص العربي إعادة تركيب بيتاً بيتاً من مصور ورقي مع مقاطعة بالطبعة الولوفية كلمة كلمة والترجمة الفرنسية المعتمدة — يتطلب المراجعة قبل الاعتماد النهائي.',
        en: 'A qasida of spiritual counsels composed by the young Cheikh Ibrâhîm Niass around 1342H (~1924) — “the spirit of right conduct”, 108 verses of wisdom and education per his own colophon. Working edition: the Arabic text is a verse-by-verse reconstruction from a community scan, cross-checked with the word-by-word Wolof edition and the aligned community French translation — review required before final validation.',
      },
      passage: {
        fr: 'reconstruction de travail non relue · traduction française communautaire',
        ar: 'إعادة تركيب غير مراجعة · ترجمة فرنسية معتمدة',
        en: 'unreviewed working reconstruction · community French translation',
      },
    },
    loadIndex: async () => (await import('@/content/ruh-al-adab/index.json')).default as never,
    loadPage: async (n) => {
      try {
        return (await import(`@/content/ruh-al-adab/p${String(n).padStart(3, '0')}.json`)).default as WorkPage
      } catch {
        return null
      }
    },
  },
}

export function getWork(slug: string): WorkDef | null {
  // Recherche dans le registre seulement : la visibilité effective (git + Directus) est asynchrone
  // et relève de src/lib/works-visibility.ts.
  return works[slug] ?? null
}

// Visibilité par défaut du registre git, synchrone — ne pas l'utiliser pour le rendu public :
// la décision effective doit passer par la fusion asynchrone de src/lib/works-visibility.ts.
export const isWorkVisible = (w: WorkDef): boolean => w.published !== false

export type WorkGroup = 'treatises' | 'poetry' | 'prayers' | 'texts'

/** Ordre du catalogue ; un ouvrage non classé rejoint « texts ». */
const WORK_GROUPS: Record<Exclude<WorkGroup, 'texts'>, string[]> = {
  treatises: ['jawahir-al-maani'],
  poetry: ['diwan1-taysir', 'diwan2-iksir', 'diwan3-salwat', 'diwan4-awthaq', 'diwan5-shifa', 'diwan6-manasik', 'nur-al-haqq', 'sayr-al-qalb', 'kanz-al-arifin', 'ruh-al-adab'],
  prayers: ['dua-khatm-al-quran', 'dua-al-wazifa'],
}

export function groupWorks(list: WorkDef[]): { group: WorkGroup; works: WorkDef[] }[] {
  const classified = Object.entries(WORK_GROUPS).map(([group, slugs]) => ({
    group: group as WorkGroup,
    works: slugs.flatMap((slug) => list.filter((w) => w.slug === slug)),
  }))
  const known = new Set(Object.values(WORK_GROUPS).flat())
  return [...classified, { group: 'texts' as const, works: list.filter((w) => !known.has(w.slug)) }].filter((g) => g.works.length > 0)
}

/** « automatique (non relue) », « Pr. … » : le libellé « Traduction » est porté par la page. */
export const translationCredit = (meta: WorkMeta): string => meta.translator.replace(/^traduction\s+/i, '')
