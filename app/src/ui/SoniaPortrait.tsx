/**
 * 사서 소냐의 얼굴 그림.
 *
 * 사서의 말 상자는 말이 바뀔 때마다 다시 그려지고, 그때마다 그림을 서버에 다시 물어봅니다
 * (개발 서버는 이 그림을 no-cache로 주기 때문). 그래서 서버가 잠시 멈추면 깨진 그림이 보였어요(12/23).
 * 처음 한 번만 받아 이 브라우저 안의 사본(blob 주소)을 만들어 두고, 그 뒤로는 그 사본을 씁니다.
 * 그래도 받지 못하면 깨진 그림 대신 빈 액자만 남깁니다.
 */
const PORTRAIT_PATH = '/sonia-portrait.png';
let portraitUrl = PORTRAIT_PATH;

if (typeof window !== 'undefined' && typeof fetch === 'function') {
  fetch(PORTRAIT_PATH)
    .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
    .then((blob) => {
      portraitUrl = URL.createObjectURL(blob);
    })
    .catch(() => {
      // 받지 못해도 괜찮음: 처음 주소로 계속 시도하고, 실패하면 아래 onError가 빈 액자로 둡니다
    });
}

export function SoniaPortrait() {
  return (
    <img
      class="portrait"
      src={portraitUrl}
      alt=""
      draggable={false}
      onError={(event) => event.currentTarget.classList.add('missing')}
    />
  );
}
