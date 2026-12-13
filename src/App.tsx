import { useEffect, useMemo, useRef, useState } from 'react';
import { STARS, formatDec, formatRa, horizontalCoordinates, type Star } from './astro';
import { drawPsf, matrixPreview, runSimulation, type Simulation } from './ao';
import Surface3D from './components/Surface3D';

const DEFAULT_DATE = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function buildStellariumUrl(starName: string, dateText: string, latitude: number, longitude: number): string {
  const date = new Date(dateText);
  if (Number.isNaN(date.getTime())) return 'https://stellarium-web.org/';
  const params = new URLSearchParams({
    date: date.toISOString(),
    lat: String(latitude),
    lng: String(longitude),
    elev: '0',
  });
  const target = starName.replace(/\\s+/g, '');
  return `https://stellarium-web.org/skysource/${encodeURIComponent(target)}?${params.toString()}`;
}

function PsfCard({ title, subtitle, values }: { title: string; subtitle: string; values: Float64Array }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => drawPsf(ref.current, values), [values]);
  return <div className="psf-card"><div className="psf-title">{title}</div><canvas ref={ref} width={256} height={256} /><small>{subtitle}</small></div>;
}

function MatrixTable({ title, data, rowLimit = 8, colLimit = 8 }: { title: string; data: number[][]; rowLimit?: number; colLimit?: number }) {
  const shown = matrixPreview(data, rowLimit, colLimit);
  return <div className="matrix-card"><div className="matrix-heading">{title}<span>{data.length} × {data[0]?.length ?? 0}</span></div><div className="matrix-scroll"><table><tbody>{shown.map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody></table></div><small>일부 원소 미리보기 · 실제 계산 행렬 사용</small></div>;
}

export default function App() {
  const [starId, setStarId] = useState('polaris');
  const [latitude, setLatitude] = useState(37.5665);
  const [longitude, setLongitude] = useState(126.9780);
  const [dateText, setDateText] = useState(DEFAULT_DATE);
  const [stellariumUrl, setStellariumUrl] = useState(() => buildStellariumUrl('Polaris', DEFAULT_DATE(), 37.5665, 126.9780));
  const [locationMessage, setLocationMessage] = useState('기본 위치: 서울');
  const [strength, setStrength] = useState(1.15);
  const [wind, setWind] = useState(12);
  const [wavelength, setWavelength] = useState(550);
  const [running, setRunning] = useState(true);
  const [seed, setSeed] = useState(31415);
  const [sim, setSim] = useState<Simulation | null>(null);
  const [error, setError] = useState('');

  const selectedStar = STARS.find(s => s.id === starId) ?? STARS[0];
  const observationDate = useMemo(() => new Date(dateText), [dateText]);
  const position = useMemo(
    () => horizontalCoordinates(selectedStar, observationDate, latitude, longitude),
    [selectedStar, observationDate, latitude, longitude],
  );
  const visible = position.altitude > 0;

  // Stellarium Web accepts date (UTC), latitude and longitude in its URL.
  // Debounce changes so typing coordinates does not reload the iframe per keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setStellariumUrl(buildStellariumUrl(selectedStar.name, dateText, latitude, longitude));
    }, 500);
    return () => window.clearTimeout(timer);
  }, [selectedStar.name, dateText, latitude, longitude]);

  useEffect(() => {
    try {
      setSim(runSimulation(strength, seed, wavelength));
      setError('');
    } catch (e) {
      console.error(e);
      setError('시뮬레이션 계산 중 오류가 발생했습니다. 설정값을 확인하고 다시 실행하세요.');
    }
  }, [strength, seed, wavelength]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setSeed(v => v + Math.max(1, Math.round(wind / 5))), 1600);
    return () => window.clearInterval(timer);
  }, [running, wind]);

  const useLocation = () => {
    if (!navigator.geolocation) { setLocationMessage('이 브라우저는 위치 정보를 지원하지 않습니다.'); return; }
    setLocationMessage('현재 위치 확인 중…');
    navigator.geolocation.getCurrentPosition(
      p => {
        setLatitude(Number(p.coords.latitude.toFixed(4)));
        setLongitude(Number(p.coords.longitude.toFixed(4)));
        setLocationMessage('현재 위치를 적용했습니다.');
      },
      () => setLocationMessage('위치 권한을 얻지 못했습니다. 위도와 경도를 직접 입력하세요.'),
      { enableHighAccuracy: false, timeout: 10000 },
    );
  };

  const chooseStar = (star: Star) => {
    const alt = horizontalCoordinates(star, observationDate, latitude, longitude).altitude;
    if (alt <= 0) {
      setError(`${star.common}은(는) 현재 지평선 아래에 있어 선택할 수 없습니다. 시간 또는 관측 위치를 변경하세요.`);
      return;
    }
    setStarId(star.id);
    setError('');
  };

  const resetSimulation = () => { setSeed(v => v + 7919); setRunning(true); };

  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="#top"><span className="brand-mark">AO</span><span>ADAPTIVE OPTICS <em>LAB</em></span></a>
      <nav><a href="#sky">천체 관측</a><a href="#results">보정 결과</a><a href="#math">계산 과정</a><a href="#surfaces">3D 시각화</a></nav>
      <span className="status-pill"><i /> BROWSER SIMULATION</span>
    </header>

    <section className="hero" id="top">
      <div className="eyebrow">ATMOSPHERIC TURBULENCE · WAVEFRONT CORRECTION</div>
      <h1>흐려진 별빛을<br /><span>다시 선명하게.</span></h1>
      <p>대기 난류가 별빛의 파면을 왜곡하는 과정과 Shack–Hartmann 센서 및 변형 거울을 이용한 적응 광학 보정을 시각적으로 탐구합니다.</p>
      <div className="hero-tags"><span>01 / Observe</span><span>02 / Measure</span><span>03 / Correct</span></div>
    </section>

    <section className="panel sky-panel" id="sky">
      <div className="section-head"><div><div className="eyebrow">01 · OBSERVATION</div><h2>하늘과 관측 대상</h2></div><span className="section-note">천체의 좌표는 선택한 시간과 위치로 계산</span></div>
      <div className="sky-layout">
        <div className="sky-view">
          <div className="stellarium-frame-wrap">
            <iframe title="Stellarium Web sky viewer" src={stellariumUrl} loading="lazy" referrerPolicy="no-referrer" />
            <div className="frame-fallback"><span>관측 조건 변경 시 Stellarium 화면도 자동 갱신됩니다.</span><a className="button button-primary" href={stellariumUrl} target="_blank" rel="noreferrer">현재 조건으로 새 탭에서 열기 ↗</a></div>
          </div>
          <div className="sky-foot"><span>날짜·시간·위치·대상 자동 동기화</span><span>Stellarium Web</span></div>
        </div>
        <div className="observation-controls">
          <div className="control-block">
            <label>관측 위치</label>
            <div className="two-inputs"><input aria-label="위도" type="number" min="-90" max="90" step="0.0001" value={latitude} onChange={e => setLatitude(Number(e.target.value))} /><input aria-label="경도" type="number" min="-180" max="180" step="0.0001" value={longitude} onChange={e => setLongitude(Number(e.target.value))} /></div>
            <div className="field-hints"><span>위도 °</span><span>경도 °</span></div>
            <button className="button button-secondary full" onClick={useLocation}>◎ 현재 위치 사용</button>
            <small className="muted">{locationMessage}</small>
          </div>
          <div className="control-block">
            <label htmlFor="obs-date">관측 날짜 및 시간</label>
            <input id="obs-date" type="datetime-local" value={dateText} onChange={e => setDateText(e.target.value)} />
            <small className="muted">입력 시간은 브라우저의 현지 시간대로 해석됩니다.</small>
          </div>
          <div className="control-block">
            <label htmlFor="star-select">관측할 항성</label>
            <select id="star-select" value={starId} onChange={e => chooseStar(STARS.find(s => s.id === e.target.value) ?? STARS[0])}>
              {STARS.map(star => <option key={star.id} value={star.id}>{star.common} · {star.name}</option>)}
            </select>
            <div className="selected-info">
              <div><small>SELECTED STAR</small><strong>{selectedStar.common} <span>{selectedStar.name}</span></strong></div>
              <div className="visibility">{visible ? '관측 가능' : '지평선 아래'}</div>
              <div className="coord-grid">
                <span>적경 <b>{formatRa(selectedStar.raHours)}</b></span>
                <span>적위 <b>{formatDec(selectedStar.decDeg)}</b></span>
                <span>고도 <b>{position.altitude.toFixed(2)}°</b></span>
                <span>방위각 <b>{position.azimuth.toFixed(2)}°</b></span>
                <span>겉보기 등급 <b>{selectedStar.magnitude.toFixed(2)}</b></span>
              </div>
            </div>
          </div>
          <div className="callout">관측 날짜·시간(UTC 변환), 위도·경도, 선택한 항성을 Stellarium Web URL 매개변수로 전달합니다. 입력 변경 후 약 0.5초 뒤 화면이 갱신됩니다. 단, Stellarium 내부에서 클릭한 천체를 이 사이트로 가져오는 기능은 외부 페이지의 교차 출처 보안 제한 때문에 지원하지 않습니다. 항성은 점광원으로 근사하며 겉보기 등급에 따른 광자 잡음은 아직 모델링하지 않습니다.</div>
        </div>
      </div>
    </section>

    <section className="panel settings-panel">
      <div className="section-head"><div><div className="eyebrow">02 · MODEL PARAMETERS</div><h2>시뮬레이션 조건</h2></div><button className="button button-secondary" onClick={resetSimulation}>↻ 새 난류 생성</button></div>
      <div className="settings-grid">
        <div className="slider-setting"><label>대기 난류 강도 <b>{strength.toFixed(2)} rad RMS</b></label><input type="range" min="0.1" max="2.8" step="0.05" value={strength} onChange={e => setStrength(Number(e.target.value))} /><small>위상 화면의 RMS 강도 조절</small></div>
        <div className="slider-setting"><label>대기 풍속 <b>{wind} m/s</b></label><input type="range" min="0" max="30" step="1" value={wind} onChange={e => setWind(Number(e.target.value))} /><small>시간에 따른 난류 화면 갱신 속도에 반영</small></div>
        <div className="slider-setting"><label>관측 파장 <b>{wavelength} nm</b></label><input type="range" min="450" max="850" step="10" value={wavelength} onChange={e => setWavelength(Number(e.target.value))} /><small>변형 거울 표면 높이 환산에 반영</small></div>
      </div>
      <div className="run-row"><button className={running ? 'button button-live' : 'button button-primary'} onClick={() => setRunning(v => !v)}>{running ? 'Ⅱ  난류 애니메이션 정지' : '▶  난류 애니메이션 재생'}</button><span>화면 갱신 약 0.6 Hz · 내부 계산은 교육용 이산 모델</span></div>
      {error && <div className="error-banner" role="alert">{error}</div>}
    </section>

    <section className="panel results-panel" id="results">
      <div className="section-head"><div><div className="eyebrow">03 · POINT SPREAD FUNCTION</div><h2>별빛 왜곡과 보정 결과</h2></div><span className="live-label"><i /> {running ? 'LIVE SIMULATION' : 'PAUSED'}</span></div>
      {sim && <div className="psf-grid">
        <PsfCard title="보정 전 · DISTORTED" subtitle="대기 위상 오차 적용" values={sim.before} />
        <PsfCard title="보정 후 · AO CORRECTED" subtitle="센서 측정 및 DM 보정 적용" values={sim.after} />
        <PsfCard title="이상적 · DIFFRACTION LIMITED" subtitle="대기 위상 오차가 없는 기준 PSF" values={sim.ideal} />
      </div>}
      {sim && <div className="metrics-grid">
        <div className="metric"><small>STREHL RATIO · BEFORE</small><strong>{sim.strehlBefore.toFixed(3)}</strong></div>
        <div className="metric highlight"><small>STREHL RATIO · AFTER</small><strong>{sim.strehlAfter.toFixed(3)}</strong></div>
        <div className="metric"><small>RMS WFE · BEFORE</small><strong>{(sim.rmsBefore * wavelength / (2 * Math.PI)).toFixed(1)} <i>nm</i></strong></div>
        <div className="metric"><small>RMS WFE · AFTER</small><strong>{(sim.rmsAfter * wavelength / (2 * Math.PI)).toFixed(1)} <i>nm</i></strong></div>
        <div className="metric"><small>FWHM · BEFORE</small><strong>{sim.fwhmBefore.toFixed(1)} <i>px</i></strong></div>
        <div className="metric"><small>FWHM · AFTER</small><strong>{sim.fwhmAfter.toFixed(1)} <i>px</i></strong></div>
      </div>}
      <p className="explain-note">PSF는 원형 동공을 통과한 복소 전기장을 2차원 FFT하여 계산합니다. Strehl은 이상적 PSF 대비 계산된 peak 비율이며, FWHM은 이산 이미지에서 추정한 근사값입니다.</p>
    </section>

    <section className="panel math-panel" id="math">
      <div className="section-head"><div><div className="eyebrow">04 · WAVEFRONT SENSING & CONTROL</div><h2>센서 측정값과 제어 행렬</h2></div><span className="section-note">Shack–Hartmann · 8 × 8 렌즈릿 / 8 × 8 DM</span></div>
      {sim && <div className="matrix-grid">
        <MatrixTable title="센서 측정 벡터 · s" data={Array.from({ length: sim.sensor.length }, (_, i) => [sim.sensor[i]])} rowLimit={12} colLimit={1} />
        <MatrixTable title="상호작용 행렬 · A" data={sim.interaction} rowLimit={8} colLimit={8} />
        <MatrixTable title="제어 행렬 · C" data={sim.control} rowLimit={8} colLimit={8} />
        <MatrixTable title="액추에이터 명령 · u" data={sim.control.map(row => [row.reduce((sum, v, i) => sum + v * sim.sensor[i], 0)])} rowLimit={12} colLimit={1} />
      </div>}
      <div className="formula-strip"><span>s = A · u</span><span>u = (AᵀA + λI)⁻¹ Aᵀs</span><span>잔여 파면 = 대기 파면 − DM 보정 파면</span></div>
      <p className="explain-note">제어기는 정규화 최소제곱(regularized least squares)으로 계산합니다. 화면에는 실제 계산에 사용한 행렬의 일부 원소를 표시합니다.</p>
    </section>

    <section className="panel surfaces-panel" id="surfaces">
      <div className="section-head"><div><div className="eyebrow">05 · 3D SURFACE VIEW</div><h2>파면과 변형 거울</h2></div><span className="section-note">마우스로 회전 · 휠로 확대</span></div>
      {sim && <div className="surface-grid"><Surface3D values={sim.phase} title="대기 난류 파면" unit="rad" /><Surface3D values={sim.mirror} title="변형 거울 표면" unit="nm" /></div>}
      <div className="surface-legend"><span><i className="legend-blue" />대기 위상 왜곡</span><span><i className="legend-green" />DM 표면 변형</span></div>
    </section>

    <footer><div className="footer-brand">ADAPTIVE OPTICS <em>LAB</em></div><p>Educational simulation · Not an observatory-grade instrument model</p><a href="https://github.com/YJH31415/AdaptiveOptics6" target="_blank" rel="noreferrer">GitHub Repository ↗</a></footer>
  </main>;
}