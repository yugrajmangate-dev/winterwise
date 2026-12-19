/** Safety text shared by the answer card and the Travel Safety Center. */

export const SAFETY_TIPS = {
  en: [
    'Slow down so you can stop well within the distance you can see.',
    'Use low beam and fog lamps; high beam reflects off fog and reduces visibility.',
    'Keep a generous following gap and track the left edge line, not tail lights ahead.',
    'Never stop on the carriageway; pull completely off the road with hazard lights on.',
  ],
  hi: [
    'गति धीमी रखें ताकि जितनी दूरी दिखाई दे, उतनी ही दूरी में गाड़ी रोक सकें।',
    'लो बीम और फॉग लैंप का उपयोग करें; हाई बीम कोहरे से टकराकर आँखों को चौंधियाता है।',
    'आगे की गाड़ी से लंबी दूरी रखें और टेल लाइट के बजाय बाएँ किनारे की रेखा का अनुसरण करें।',
    'मुख्य सड़क पर कभी न रुकें; रुकना ज़रूरी हो तो सड़क से पूरी तरह हटकर हैज़र्ड लाइट जलाएँ।',
  ],
};

export const WINTER_TIPS = {
  en: [
    'Before you leave: clean the windscreen, check wipers, demister, headlights and fog lamps.',
    'Keep your phone charged and share your route and arrival time with family.',
    'Carry water, a blanket or warm clothes and some food in case of long jams.',
    'Avoid the worst fog hours late at night and early morning when you can.',
    'Take a break if your eyes get tired; fog driving needs full attention.',
  ],
  hi: [
    'निकलने से पहले: शीशा साफ़ करें, वाइपर, डिफॉगर, हेडलाइट और फॉग लैंप जाँच लें।',
    'फ़ोन चार्ज रखें और अपना रास्ता व पहुँचने का समय परिवार को बताएँ।',
    'लंबे जाम के लिए पानी, कंबल या गर्म कपड़े और कुछ खाना साथ रखें।',
    'हो सके तो देर रात और सुबह-सुबह के सबसे घने कोहरे के समय से बचें।',
    'आँखें थकें तो रुककर आराम करें; कोहरे में पूरा ध्यान चाहिए।',
  ],
};

export const SEVERE_STEPS = {
  en: [
    'Best choice: wait and leave at the safer time shown above.',
    'If you are already driving, slow right down and pull into a fuel station or dhaba to wait it out; never stop on the shoulder.',
    'Switch on low beam and fog lamps. Use hazard lights only when stopped off the road.',
    'Call 1033 for highway help or 112 in an emergency.',
  ],
  hi: [
    'सबसे अच्छा: रुकें और ऊपर बताए सुरक्षित समय पर निकलें।',
    'अगर गाड़ी चला रहे हैं, तो गति बहुत कम करें और किसी पेट्रोल पंप या ढाबे पर रुककर कोहरा छँटने दें; सड़क किनारे कभी न रुकें।',
    'लो बीम और फॉग लैंप चालू रखें। हैज़र्ड लाइट सिर्फ़ सड़क से हटकर रुकने पर।',
    'हाईवे मदद के लिए 1033 या आपात स्थिति में 112 पर कॉल करें।',
  ],
};

/** Indian emergency numbers (nationwide). */
export const EMERGENCY = [
  { number: '112', en: 'All emergencies (police, fire, ambulance)', hi: 'सभी आपात स्थितियाँ (पुलिस, फायर, एम्बुलेंस)' },
  { number: '1033', en: 'NHAI highway helpline: accidents, breakdowns on national highways', hi: 'NHAI हाईवे हेल्पलाइन: राष्ट्रीय राजमार्ग पर दुर्घटना, गाड़ी खराब' },
  { number: '108', en: 'Ambulance', hi: 'एम्बुलेंस' },
];
