// 신호 교차로에서 세로 길이 큰길인가(옛 도시의 줄 번호로 정한다). 일꾼(city/worker.js)도 읽으므로 three를 쓰는 city.js에서 떼어 냈다
const mod = (n, d) => ((n % d) + d) % d;
export const mainV = (k, m) => { const a = mod(k, 12) === 0, b = mod(m, 12) === 0; return a !== b ? a : mod((k + m) / 4, 2) === 0; };
