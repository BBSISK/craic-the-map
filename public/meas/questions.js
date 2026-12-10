/* Meas question bank (preview: 15 questions, 3 days of 5).
   l = level 1-5. a = our answer. lo/hi = slider range as powers of ten.
   Levels 4-5 are Fermi questions: "factors" is the break-it-down working; the factors multiply to the answer.
   A factor with fixed:true is a plain conversion the player isn't asked to guess.
   Every answer has a source; "assume" marks a stated assumption rather than a published figure. */
const QUESTIONS = [
  /* ---------- level 1: quick guess ---------- */
  { id: "leitrim", l: 1, q: "How many people live in Co. Leitrim?", unit: "people", a: 35199, lo: 3, hi: 6.2,
    fact: "Leitrim is the least populated county in the State, but it grew 10% between 2016 and 2022.",
    src: { name: "CSO, Census 2022", url: "https://www.cso.ie/en/csolatestnews/pressreleases/2023pressreleases/pressstatementcensusofpopulation2022-summaryresultsleitrim/" } },
  { id: "tds", l: 1, q: "How many TDs sit in the Dáil?", unit: "TDs", a: 174, lo: 0.7, hi: 3.4,
    fact: "The 34th Dáil, elected in November 2024, has 174 seats, 14 more than the one before.",
    src: { name: "Oireachtas, 34th Dáil", url: "https://en.wikipedia.org/wiki/34th_D%C3%A1il" } },
  { id: "state", l: 1, q: "How many people were in the Republic on census night 2022?", unit: "people", a: 5149139, lo: 5, hi: 8.2,
    fact: "It was the first census since 1851 to count more than five million people in the State.",
    src: { name: "CSO, Census 2022", url: "https://www.cso.ie/en/csolatestnews/pressreleases/2023pressreleases/pressstatementcensusofpopulation2022-summaryresults/" } },

  /* ---------- level 2: measure it ---------- */
  { id: "spire", l: 2, q: "How tall is the Spire on O'Connell Street?", unit: "metres", a: 120, lo: 0.6, hi: 3.3,
    fact: "The stainless-steel Spire is 120 m tall but only 3 m wide at its base. It was finished in January 2003.",
    src: { name: "Spire of Dublin", url: "https://en.wikipedia.org/wiki/Spire_of_Dublin" } },
  { id: "shannon", l: 2, q: "How long is the River Shannon, estuary included?", unit: "km", a: 360.5, lo: 1, hi: 4,
    fact: "258 km of that is freshwater river; the last 102 km below Limerick is tidal estuary.",
    src: { name: "River Shannon", url: "https://en.wikipedia.org/wiki/River_Shannon" } },
  { id: "carrauntoohil", l: 2, q: "How high is Carrauntoohil, Ireland's highest mountain?", unit: "metres", a: 1038.6, lo: 1.8, hi: 4.2,
    fact: "Carrauntoohil (Corrán Tuathail) in the MacGillycuddy's Reeks is 1,038.6 m, about 8½ Spires stacked up.",
    src: { name: "Carrauntoohil", url: "https://en.wikipedia.org/wiki/Carrauntoohil" } },

  /* ---------- level 3: Irish life ---------- */
  { id: "dailyirish", l: 3, q: "How many people speak Irish every day outside school or college?", unit: "people", a: 71968, lo: 2.6, hi: 6.8,
    fact: "Nearly 1.9 million said they could speak Irish in 2022, but only about 72,000 used it daily outside education.",
    src: { name: "CSO, Census 2022 Profile 8", url: "https://www.cso.ie/en/releasesandpublications/ep/p-cpp8/censusofpopulation2022profile8-theirishlanguageandeducation/irishlanguageandthegaeltacht/" } },
  { id: "sheep", l: 3, q: "How many sheep are there in the State?", unit: "sheep", a: 5098500, lo: 4, hi: 8,
    fact: "That's roughly one sheep for every person in the country. There are also 6.9 million cattle.",
    src: { name: "CSO, Crops and Livestock Survey June 2025", url: "https://www.cso.ie/en/releasesandpublications/ep/p-clsjf/cropsandlivestocksurveyfinalresultsjune2025" } },
  { id: "canirish", l: 3, q: "How many people said they can speak Irish in Census 2022?", unit: "people", a: 1873997, lo: 4.2, hi: 7.6,
    fact: "That's about 40% of people aged three and over. About 10% of them said they speak it very well.",
    src: { name: "CSO, Census 2022 Profile 8", url: "https://www.cso.ie/en/releasesandpublications/ep/p-cpp8/censusofpopulation2022profile8-theirishlanguageandeducation/irishlanguageandthegaeltacht/" } },

  /* ---------- level 4: Fermi ---------- */
  { id: "babies", l: 4, fermi: true, q: "How many babies are born in Ireland on an average day?", unit: "babies", a: 148, lo: 0, hi: 4,
    fact: "54,062 births were registered in 2024. That's about 148 a day, or one every ten minutes.",
    factors: [
      { label: "People in Ireland", v: 5149139, lo: 5.5, hi: 7.5, op: "×", unit: "people" },
      { label: "Births a year per 1,000 people", v: 10.5, lo: 0, hi: 2.5, op: "×", unit: "births" },
      { label: "Per 1,000", v: 1000, op: "÷", fixed: true },
      { label: "Days in a year", v: 365, op: "÷", fixed: true } ],
    src: { name: "CSO, Vital Statistics Yearly Summary 2024", url: "https://www.cso.ie/en/releasesandpublications/ep/p-vsys/vitalstatisticsyearlysummary2024/" } },
  { id: "waw", l: 4, fermi: true, q: "How many hours would it take to walk the whole Wild Atlantic Way?", unit: "hours", a: 500, lo: 0.8, hi: 4.4,
    fact: "The route runs 2,500 km from Malin Head to Kinsale. At 5 km/h that's 500 hours: walk 8 hours a day and you'd finish in about two months.",
    factors: [
      { label: "Length of the route", v: 2500, lo: 2, hi: 4, op: "×", unit: "km" },
      { label: "Walking speed", v: 5, lo: 0, hi: 1.5, op: "÷", unit: "km/h", assume: true } ],
    src: { name: "Fáilte Ireland (route length); walking pace assumed 5 km/h", url: "https://www.failteireland.ie/FailteIreland/media/WebsiteStructure/flipper/Buyers_Guide_Group_FIT_Organisers/files/assets/basic-html/page-50.html" } },
  { id: "handshake", l: 4, fermi: true, q: "If you shook hands with everyone in the State, one a second without stopping, how many days would it take?", unit: "days", a: 59.6, lo: 0, hi: 3.6,
    fact: "5.15 million handshakes at one a second is about 60 days nonstop. With 8 hours' sleep a night it's closer to three months.",
    factors: [
      { label: "People in the State", v: 5149139, lo: 5.5, hi: 7.5, op: "×", unit: "handshakes" },
      { label: "Seconds in a day", v: 86400, op: "÷", fixed: true } ],
    src: { name: "CSO, Census 2022 (population)", url: "https://www.cso.ie/en/csolatestnews/pressreleases/2023pressreleases/pressstatementcensusofpopulation2022-summaryresults/" } },

  /* ---------- level 5: big Fermi (range bet allowed) ---------- */
  { id: "rain", l: 5, fermi: true, q: "How many litres of rain fall on the Republic in a year?", unit: "litres", a: 9.051e13, lo: 9, hi: 15.4,
    fact: "About 90 trillion litres. Ireland averages 1,288 mm of rain a year, up about 7% on the previous 30-year average.",
    factors: [
      { label: "Area of the State", v: 70273, lo: 3.5, hi: 6, op: "×", unit: "km²" },
      { label: "Rain a year", v: 1.288, lo: -0.7, hi: 1, op: "×", unit: "metres deep" },
      { label: "Litres in 1 km² of water 1 m deep", v: 1e9, op: "×", fixed: true } ],
    src: { name: "Met Éireann 1991–2020 averages (rain); area 70,273 km²", url: "https://www.gov.ie/en/press-release/5fccc-ireland-has-become-warmer-and-wetter-in-the-last-thirty-years-met-eireann-publishes-irelands-new-climate-averages-for-1991-2020" } },
  { id: "newgrange", l: 5, fermi: true, q: "Roughly how many seconds old is Newgrange?", unit: "seconds", a: 1.6173e11, lo: 8, hi: 14,
    fact: "Newgrange was built around 3100 BC, about 5,125 years ago. That's around 160 billion seconds, so it's older than Stonehenge and the Giza pyramids.",
    factors: [
      { label: "Years since it was built", v: 5125, lo: 2.5, hi: 4.5, op: "×", unit: "years" },
      { label: "Seconds in a year", v: 31557600, op: "×", fixed: true } ],
    src: { name: "Newgrange (built c. 3100 BC)", url: "https://en.wikipedia.org/wiki/Newgrange" } },
  { id: "milk", l: 5, fermi: true, q: "How many litres of milk did Irish creameries take in during 2024?", unit: "litres", a: 8.4279e9, lo: 7, hi: 11.5,
    fact: "8.4 billion litres, almost all from about 1.6 million dairy cows. That works out at roughly 5,300 litres per cow each year.",
    factors: [
      { label: "Dairy cows", v: 1587900, lo: 5, hi: 7.5, op: "×", unit: "cows" },
      { label: "Litres per cow per year", v: 5307, lo: 2.5, hi: 4.8, op: "×", unit: "litres" } ],
    src: { name: "CSO Milk Statistics Dec 2024; Crops and Livestock June 2025 (cows)", url: "https://www.cso.ie/en/releasesandpublications/ep/p-ms/milkstatisticsdecember2024/" } }
];
/* One question per level per day; the preview cycles through these three days. */
const DAYS = [
  ["leitrim", "spire", "dailyirish", "babies", "rain"],
  ["tds", "shannon", "sheep", "waw", "newgrange"],
  ["state", "carrauntoohil", "canirish", "handshake", "milk"]
];
