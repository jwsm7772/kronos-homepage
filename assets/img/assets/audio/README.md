# KRONOS 사가 BGM (2트랙)

홈페이지 우측 하단 플레이어가 아래 두 곡을 순서대로 이어서 무한 반복합니다.

| 순서 | 트랙 탭 | 곡 제목 | 길이 | 파일 |
| --- | --- | --- | --- | --- |
| 1 | SAGA I | KRONOS | 1:10 | `kronos_saga_2.m4a` (1.7MB) |
| 2 | SAGA II | 크로노스 세계로 | 2:06 | `kronos_saga_1.m4a` (3.1MB) |

## 이 파일의 출처

- 사용자가 Suno에서 만든 두 곡이며, Suno 공유 페이지(공개)의 영상 파일에서 **오디오 트랙(AAC)만 그대로 떼어낸 것**입니다. 재인코딩하지 않아 음질은 공유본과 같습니다.
  - 공유 페이지: https://suno.com/s/16SXwRKZRcobFKsm · https://suno.com/s/ORfNPFhPvLFvOqCH
- Suno CDN의 `.m4a` 주소(`d2lwuy8qc234o3.cloudfront.net/1/clip/...`)는 암호화된 스트림이라 브라우저에서 재생되지 않습니다(2026-11-27 확인, MP4 시그니처 없음·Chromium `DEMUXER_ERROR_COULD_NOT_OPEN`). 그래서 사이트가 직접 음원을 들고 있도록 이 폴더에 넣었습니다.

## 라이선스 주의

- Suno **무료 플랜**에서 만든 곡은 비상업적 용도로만 쓸 수 있습니다. 이 홈페이지는 사업용이므로, 정식 공개 전에는 **Pro 플랜 다운로드(상업적 이용 권리 포함)** 로 받은 MP3/WAV로 교체하는 것이 안전합니다.
- 교체 방법: 받은 파일을 `kronos_saga_1.mp3` / `kronos_saga_2.mp3` 로 이 폴더에 넣고
  `python3 documents/kronos-homepage/tools/build_deploy.py` 를 실행하면 배포본·압축본·미리보기가 한 번에 갱신됩니다.
  (`index.html` 의 `TRACKS[].files` 는 `m4a → mp3 → Suno CDN` 순서로 시도하므로, m4a를 지우거나 순서를 바꾸면 mp3가 우선이 됩니다.)
