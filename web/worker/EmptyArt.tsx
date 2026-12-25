import { useId } from 'react'

// Decorative artwork stays separate from the translated titles and actions.
export function EmptyArt({ kind }: { kind: 'nearby' | 'saved' | 'shifts' }) {
  const id = useId()
  const paint = (name: string) => 'url(#' + id + name + ')'
  const blue = paint('blue'), orange = paint('orange'), glass = paint('glass')
  return <svg className="w-empty-art" aria-hidden="true" viewBox="0 0 320 204" fill="none">
    <defs>
      <linearGradient id={id+'blue'} x1=".1" x2=".85" y2="1">
        <stop stopColor="#54c3ff"/><stop offset=".5" stopColor="#1766ff"/><stop offset="1" stopColor="#193ed7"/>
      </linearGradient>
      <linearGradient id={id+'orange'} x1=".15" y1=".05" x2=".86" y2="1">
        <stop stopColor="#ffbd65"/><stop offset=".48" stopColor="#ff7032"/><stop offset="1" stopColor="#fa4423"/>
      </linearGradient>
      <linearGradient id={id+'glass'} x1=".14" x2=".76" y2="1">
        <stop stopColor="white" stopOpacity=".98"/><stop offset=".57" stopColor="#ecf7ff" stopOpacity=".87"/>
        <stop offset="1" stopColor="#93cfff" stopOpacity=".84"/>
      </linearGradient>
      <radialGradient id={id+'shadow'}><stop stopColor="#254ab8" stopOpacity=".25"/><stop offset="1" stopColor="#2755cc" stopOpacity="0"/></radialGradient>
    </defs>
    <ellipse cx="158" cy="188" rx="117" ry="14" fill={paint('shadow')}/>
    <path d="M12 115C14 69 84 150 38 149C4 149 23 64 154 85S280 153 303 84" stroke="#4f80ec" strokeDasharray="4 7" strokeWidth="2.4" strokeLinecap="round"/>
    <path d="M54 32q1 17 16 18-15 1-16 18-2-17-17-18 15-1 17-18" fill={blue}/>
    <path d="M268 103q1 14 14 15-13 1-14 15-1-14-14-15 13-1 14-15" fill={orange}/>
    <circle cx="261" cy="52" r="7" stroke="#18bdd2" strokeWidth="4"/>
    <circle cx="76" cy="164" r="4" fill="#ff8835"/>
    {kind === 'nearby' ? <>
      <path d="m78 99 55-15 57 15 47-13 25 75-60 21-74-18-72 17Z" fill={blue} stroke="#498aff" strokeWidth="2" strokeLinejoin="round"/>
      <path d="m78 91 55-15 57 15 47-13 25 75-60 21-74-18-72 17Z" fill={glass} stroke="white" strokeWidth="3" strokeLinejoin="round"/>
      <path d="m133 76 57 15 12 83-74-18Z" fill="#5099ff" opacity=".23"/>
      <path d="m61 155 68-42 68 21 49-33m-157-8 9 38 17 27m120-1-15-40-8-31" stroke="white" strokeWidth="6" opacity=".82"/>
      <path d="M95 141c38-43 19 31 67-17" stroke="#125ceb" strokeWidth="4" strokeLinecap="round" strokeDasharray="4 8"/>
      <circle cx="95" cy="141" r="7" fill="#135bf4" stroke="white" strokeWidth="3"/>
      <ellipse cx="163" cy="126" rx="23" ry="7" fill="#1c56db" opacity=".22"/>
      <path d="M162 125s-44-37-44-68a44 44 0 0 1 88 0c0 31-44 68-44 68" fill={orange} stroke="#fff5e4" strokeWidth="2"/>
      <circle cx="162" cy="57" r="18" fill="#fff5ea"/>
      <path d="M127 55q3-23 24-31" stroke="#fff" strokeOpacity=".7" strokeWidth="4" strokeLinecap="round"/>
    </> : kind === 'saved' ? <>
      <g transform="rotate(-13 151 99)">
        <rect x="84" y="22" width="125" height="141" rx="18" fill={blue} stroke="#c0f2ff" strokeWidth="2"/>
        <path d="M103 45h69M103 58h49" stroke="#b9eeff" strokeWidth="6" strokeLinecap="round"/>
      </g>
      <g transform="rotate(9 167 110)">
        <rect x="101" y="46" width="129" height="132" rx="19" fill={glass} stroke="white" strokeWidth="3"/>
        <rect x="118" y="66" width="34" height="34" rx="10" fill={blue}/>
        <path d="m139 71-13 14h8l-3 10 13-15h-8Z" fill="white"/>
        <path d="M121 118h85M121 132h58M121 155h28" stroke="#588fe8" strokeWidth="7" strokeLinecap="round" opacity=".57"/>
        <path d="M171 44q0-7 7-7h29q7 0 7 7v64l-21-15-22 15Z" fill={orange} stroke="#fff6eb" strokeWidth="2"/>
        <path d="M178 49v40" stroke="white" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round"/>
      </g>
    </> : <>
      <g transform="rotate(-8 147 99)">
        <rect x="73" y="38" width="153" height="131" rx="23" fill={blue}/>
        <rect x="73" y="32" width="153" height="131" rx="21" fill={glass} stroke="white" strokeWidth="2.5"/>
        <path d="M73 75V54a22 22 0 0 1 22-22h109a22 22 0 0 1 22 22v21Z" fill={blue}/>
        <path d="M110 22v26m78-26v26" stroke="#11399a" strokeWidth="12" strokeLinecap="round"/>
        <path d="M108 22v22m78-22v22" stroke="#83d9ff" strokeWidth="4" strokeLinecap="round"/>
        {[94,123,152,181].map(x=><g key={x} fill="#659cf3"><rect x={x} y="91" width="16" height="15" rx="4"/><rect x={x} y="120" width="16" height="15" rx="4"/></g>)}
      </g>
      <circle cx="211" cy="139" r="43" fill={orange} stroke="#fff6ed" strokeWidth="3"/>
      <path d="M211 115v24l16 9" stroke="white" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
    </>}
  </svg>
}
