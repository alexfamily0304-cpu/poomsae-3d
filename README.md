# 품새 3D

태극 1장부터 8장까지와 고려, 금강, 태백, 평원, 십진, 지태, 천권, 한수, 일여, 비각, 나르샤, 새별, 힘차리, 어울림, 야망, 새아라, 한솔, 나래, 온누리, 그리고 옛 유급자 품새 팔괘 1~8장, 2007년 무렵의 시범 품새 한류와 옛 비각을 3D 수련생이 시연하는 사이트입니다.

**바로 보기: https://alexfamily0304-cpu.github.io/poomsae-3d/**

<img src="qr-code.png" alt="사이트로 가는 QR 코드" width="200">

휴대폰 카메라로 QR 코드를 찍으면 사이트가 열립니다. `main`에 올리면 GitHub Actions가 검사와 빌드를 하고 GitHub Pages에 자동으로 올립니다(`.github/workflows/pages.yml`).

## 실행

```
npm install
npm run dev      # 개발 서버
npm run build    # dist/ 에 배포용 파일 생성
npm test         # 동작 데이터와 자세 검사
```

## 구조

| 파일 | 내용 |
| --- | --- |
| `src/forms.js` | 태극 1~8장, 고려, 금강, 태백, 평원, 십진, 지태, 천권, 한수, 일여, 비각, 나르샤, 새별, 힘차리, 어울림, 야망, 새아라, 한솔, 나래, 온누리, 팔괘 1~8장, 한류, 옛 비각의 동작 순서. 동작을 고치려면 여기부터 봅니다 |
| `src/techniques.js` | 서기, 손기술, 차기의 자세 값 |
| `src/timeline.js` | 동작 순서를 시간표로 변환. 디딤발 기준으로 발 위치를 계산 |
| `src/rig.js` | 팔다리 관절 계산(IK) |
| `src/figure.js` | 캐릭터와 도복 |
| `src/scene.js` | 도장, 조명, 카메라 |
| `src/sound.js` | 동작 소리 합성. 도복 소리(슉)와 손 부딪히는 소리(팍) |
| `src/main.js` | 화면과 조작 |
| `src/debug.js` | 자세 점검. 주소에 `?debug` 를 붙이고 콘솔에서 `__poomsae.sheet(4)` |

## 동작 자료

- 동작 번호, 서기, 사용하는 팔다리: [NBTKDA 품새 차트](https://www.nbtkda.com/taegeuk-8) 1~8장
- 진행 방향: 3·4·7·8장은 [Taekwondo Nation](https://www.taekwondonation.com/tae-kwon-do-form-8-taegeuk-pal-jang/) 설명과 대조. 1·2·5·6장은 대조할 글 자료를 구하지 못해 일반적으로 알려진 진행선을 따름
- 6장 10번 아래헤쳐막기의 손 궤적과 시간: [Tom's School 태극 6장 영상](https://www.youtube.com/watch?v=0ztTbY-KJJk) 0:38~0:44 구간에서 측정(거울 화면이라 좌우를 되돌림)
- 고려 순서: [NBTKDA 고려 차트](https://www.nbtkda.com/koryo), [Tae Kwon Do Nation](https://www.taekwondonation.com/tae-kwon-do-black-belt-form-one-koryo/), [Blue Dragon](https://www.bluedragontkd.net/poomse/koryo/), [MARTiAL YOU](https://www.martialyou.com/index.php/mr-hills-dojang/poomsae-forms/130-koryo) 대조. 번호는 30품 기준
- 고려 자세, 도는 방향, 시간: [Tom's School 고려 영상](https://www.youtube.com/watch?v=1VGIKFG7TZ0)에서 측정(거울 화면이라 좌우를 되돌림). 26번 메주먹아래표적치기는 차트에 8초로 적혀 있으나 영상대로 약 6초
- 금강 순서(27품): [NBTKDA 금강 차트](https://www.nbtkda.com/keumgang), [Tae Kwon Do Nation](https://www.taekwondonation.com/tae-kwon-do-black-belt-form-two-keumgang/), [Blue Dragon](https://www.bluedragontkd.net/poomse/keumgang/) 대조. 자세, 방향, 시간: [Tom's School 금강 영상](https://www.youtube.com/watch?v=RuyvQlciKAI)
- 태백 순서(26품): [NBTKDA 태백 차트](https://www.nbtkda.com/taebaek), [Tae Kwon Do Nation](https://www.taekwondonation.com/taebaek-poomsae/), [Blue Dragon](https://www.bluedragontkd.net/poomse/taebaek/) 대조. 자세와 방향: [Tom's School 태백 영상](https://www.youtube.com/watch?v=FAUrk2xn3vA)
- 평원 순서(21품): [NBTKDA 평원 차트](https://www.nbtkda.com/pyeongwon). 자세, 방향, 속도: [Tom's School 평원 영상](https://www.youtube.com/watch?v=bvhp0A6IERQ)
- 십진 순서(22품, 기합 세 번): [NBTKDA 십진 차트](https://www.nbtkda.com/sipjin). 방향: [경기도태권도협회 십진 영상](https://www.youtube.com/watch?v=WbNig6sQMFQ). 황소막기는 차트의 5초 대신 빠르게 한다
- 지태 순서(22품): [NBTKDA 지태 차트](https://www.nbtkda.com/jitae). 12~16 방향: [지태 시범 영상](https://www.youtube.com/shorts/joLFgBR7i4M)
- 천권 순서(21품): [NBTKDA 천권 차트](https://www.nbtkda.com/cheonkwon). 방향: [천권 시범 영상](https://www.youtube.com/watch?v=RoETl5GEZ4Q)
- 한수 순서(21품): [NBTKDA 한수 차트](https://www.nbtkda.com/hansu). 방향: [한수 시범 영상](https://www.youtube.com/watch?v=o-Gwkol3fvc)
- 일여 순서(12품): [NBTKDA 일여 차트](https://www.nbtkda.com/ilyeo). 방향: [일여 시범 영상](https://www.youtube.com/watch?v=jeZxhYwY--U)
- 비각 순서(50동작): [Taekwondo Wiki 비각 설명](https://taekwondo.fandom.com/wiki/Bigak) (공식 자료가 아니라 영상을 보고 적은 초안). 대각선 방향은 이 설명을 따랐다
- 나르샤 순서(51동작): [Taekwondo Wiki 나르샤 설명](https://taekwondo.fandom.com/wiki/Nareusya) (영상을 보고 적은 초안). 비각·나르샤 같은 경연 품새는 초록 도복을 입고, 도복 버튼으로 주황 도복으로 바꾼다
- 새별 순서(59동작): [Taekwondo Wiki 새별 설명](https://taekwondo.fandom.com/wiki/Saebyeol), 힘차리 순서(86동작): [Taekwondo Wiki 힘차리 설명](https://taekwondo.fandom.com/wiki/Himchari). 둘 다 영상을 보고 적은 초안이다
- 어울림 순서(56동작): [Taekwondo Wiki 어울림 설명](https://taekwondo.fandom.com/wiki/Eoullim) (영상을 보고 적은 초안). 기합 자리는 설명에 없어 41·56번으로 정했다
- 야망(28동작): 글로 된 순서를 찾지 못해 [국기원 야망 시범 영상](https://www.youtube.com/watch?v=t8lUAEmbAvA)과 [WTU 야망 전체 시범](https://www.youtube.com/watch?v=1Ys0Ek2eGPs)을 1초씩 끊어 보고 만든 근사치. 기합 자리(16·24번)도 짐작이다
- 새아라(27동작): 야망처럼 [국기원 새아라 시범 영상](https://www.youtube.com/watch?v=uemsvmFmqeA)을 1초씩 끊어 보고 만든 근사치. 게임 목록에는 띠 묶기와 피구가 있다
- 한솔 순서(63동작): [Taekwondo Wiki 한솔 설명](https://taekwondo.fandom.com/wiki/Hansol) (영상을 보고 적은 초안). 두 번째 기합 자리(61번)는 짐작이다
- 나래(25동작): 글로 된 순서가 없어 [국기원 나래 시범 영상](https://www.youtube.com/watch?v=EcUxmg5W8yQ)을 끊어 보고 만든 근사치. 기합 자리도 짐작
- 온누리(44동작): 나래처럼 [국기원 온누리 시범 영상](https://www.youtube.com/watch?v=kgrxQwwFjPo)을 끊어 보고 만든 근사치. 기합 자리도 짐작
- 팔괘 1~8장 순서: [Taekwondo Wiki 팔괘 설명](https://taekwondo.fandom.com/wiki/Palgwae_Il_Jang) (1~8장 각 쪽). 편손끝세워찌르기는 눌러막기+찌르기 동작으로, 멍에빼기·뒤지르기 등은 비슷한 동작으로 근사했다
- 화면 오른쪽 아래 확대·축소 버튼으로 가까이 볼 수 있다. 온누리 43번 앉아 차기는 낮게 앉아 두 손으로 바닥을 짚고 찬다
- 한류(30동작)·옛 비각(28동작): 글로 된 순서가 없어 [한류 시범 영상](https://www.youtube.com/watch?v=UirjA65EjDE)과 [한류·비각 시범 영상](https://www.youtube.com/watch?v=FQSIg22wtjE)을 끊어 보고 만든 근사치. 기합 자리도 짐작
- 빠르기(품새의 `tempo`): 국기원 공식 시범 영상(KUKKIWON WORLD TAEKWONDO HEADQUARTERS 채널의 태극 2·3·4·7·8장, 금강, 태백, 평원, 십진, 지태, 천권, 한수)과 [국기원&ATU 나르샤 시범](https://www.youtube.com/watch?v=X5azrwwKdjo)에서 첫 동작 시작부터 마지막 동작 끝까지 잰 길이에 맞췄다. 기술을 뻗는 구간은 조금만 바꾸고 동작 사이 멈춤을 주로 늘이고 줄인다. 두번지르기 간격과 천천히 하는 동작의 시간은 그대로 둔다. 태극 1·5·6장, 고려, 일여, 힘차리, 어울림은 영상과 이미 비슷해서 그대로 뒀고, 그 밖의 품새는 끊김 없는 한 사람 시범 영상을 찾지 못해 그대로다
- 배경은 태권도장(`src/dojang.js`): 파란 매트, 나무 바닥, 태극기, 태권도 현판, 거울, 창문
- 위쪽 탭은 두 줄: 윗줄에서 묶음(태극·유단자·경연·팔괘·옛 품새)을 고르면 아랫줄에 그 묶음의 품새만 나온다. 묶음마다 마지막으로 본 품새를 기억한다. "전체화면" 버튼: 전체화면이 막힌 브라우저에서는 옆 목록을 숨겨 넓게 보여 준다
- 세계태권도연맹 경기의 비각 1~3장: 1장은 옛 비각(2007)을 바탕으로, 2장은 비각(2016), 3장은 나르샤와 같다 ([Taekwondo Wiki](https://taekwondo.fandom.com/wiki/Bee-gak_Sam_Jang))
- 검은 도복은 유단자 품새(고려부터)에서만 입을 수 있다
- 차트와 다르게 적용한 곳
  - 6장 11번 얼굴손날비틀어막기: 차트는 오른손, 여기서는 앞발의 반대 손인 왼손
  - 6장 번호: 차트의 10b 를 11번으로 나누고 뒤 번호를 맞춤(차트에는 15번이 없음)
  - 8장 4~6번 외산틀막기와 당겨턱지르기: 차트와 좌우가 반대(다른 두 자료가 일치하는 쪽을 따름)

심사나 대회 준비에 쓰기 전에는 사범님이나 국기원 교본으로 확인하세요.
