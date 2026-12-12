# to-do

## global math/stats

[ ] Сделать подсчет баллов и икю - основываясь на основном тесте? посчитать мин макс и средние?
у интер теста есть плато от 0 до 10-15, нелинейная шкала.  
[ ] собрать реальные результаты и на их основе посчитать икю по нормал распределению и отклонению

## ui

[ ] починить ширину для ультра узких экранов (z fold) [slojno]

[] починить дебуг инфо для свг - можно врапнуть дивом патерны, и навесить афтер как на матрицах,
потому что на свг афтер не вешается

---

## server

[] Сделать регу - фире.аус

## analytics

[ ] переехать чисто на GTM (`gtm-code.js`, `data-gtm.js`, `*.gtm.js`), убрать Meta Pixel и GA4 из кода:

- в контейнере GTM завести теги GA4 и Meta Pixel + Custom Event триггеры на наши события
- перенести события: `data-fbq` / `data-ga` → `data-gtm`, `logEvent(...)` / `window.fbq(...)` в `*.ga.js`, `*.fbq.js`, `result.js` → `window.dataLayer.push({ event, ...params })`
- удалить `meta-pixel-code.js`, `meta-data-fbq.js`, `data-ga.js`, `*.fbq.js`, `*.ga.js`, noscript-пиксель Meta в html, `getAnalytics` из `endpoints/firebase.init.js` и `endpoints/firebase.js`
- проверить, что события не дублируются (GTM Preview + Meta Events Manager + GA4 DebugView)
- обновить `docs/gdpr-plan.md`: consent теперь через GTM (Consent Mode v2), а не отдельно для GA и Pixel

## done

[x] Сделать сбор доп вопросов возраст пол и тд -- форма, сохр в фиребазу

---

## top-10-langs (ukr - top30)

Here are the top 10 most spoken languages in the world by total speakers (native + non-native):

English – ~1.5 billion speakers 🌍
Mandarin Chinese – ~1.1 billion 🏮
Hindi – ~600 million 🇮🇳
Spanish – ~500 million 🇪🇸
French – ~310 million 🇫🇷
Modern Standard Arabic – ~274 million 🕌
Bengali – ~273 million 🇧🇩
Portuguese – ~265 million 🇵🇹 🇧🇷
Russian – ~258 million 🇷🇺
Urdu – ~231 million 🇵🇰
These rankings are based on total speakers (not just native).

## how-to true iq scale (mine)

- calc ratio answered/total
  new questions will make it more precise?
  how to not include old 40/40? or 5/5 to be extra iq?
- put it on scale
- calc median - this is 100iq

|  society |    % | iq    | results needed |
| -------: | ---: | ----- | -------------: |
|    mensa |   2% | 130iq |             50 |
| intertel |   1% | 135iq |            100 |
|  3-nines | 0.1% | 146iq |           1000 |

## based on inter iq

| iq      | %   |
| ------- | --- |
| ..-70   | 2   |
| 70-79   | 7   |
| 80-89   | 16  |
| 90-109  | 50  |
| 110-119 | 16  |
| 120-129 | 7   |
| 130+..  | 2   |
