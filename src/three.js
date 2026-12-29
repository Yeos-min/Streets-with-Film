// three를 화면·일꾼(web worker)·node가 같은 줄로 가져다 쓰게 하는 문(2026-12-26, 웹 워커).
// 일꾼 안에서는 페이지의 importmap이 안 먹어서 'three'라는 이름을 못 푼다. 도시를 만드는 코드는 import * as THREE from 'three' 대신 이 파일을 쓴다: import THREE from '…/src/three.js'
const worker = typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope;
export default await import(worker ? 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js' : 'three');
