import React from 'react'
import {reportLinks} from './reportLinks.js'
import './reportLinks.css'

function External(){
  return <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16"
    stroke="currentColor" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 3H3v10h10v-3M8 8l5-5M9 3h4v4"/>
  </svg>
}

// This component deliberately accepts no destination, description or draft.
export default function ReportLinks(){
  return <section className="sfb-links" aria-label="在 GitHub 报告问题">
    <div className="sfb-targets">
      <a data-report="public" {...reportLinks.bug}>公开报错<External/></a>
      <a data-report="private" {...reportLinks.security}>私下报告安全问题<External/></a>
    </div>
    <p>点击后在 GitHub 新页打开，不会附带草稿或截图。公开报错会显示账号，请重新描述问题，只附脱敏证据，勿上传原件。</p>
    <details>
      <summary>地图纠偏、玩法建议或找不到私密入口？</summary>
      <p>请用<a data-report="forms" {...reportLinks.forms}>其他公开表单<External/></a>选择地理纠偏或创意提案。
        若私密报告未开放，请在创意提案各必填栏只写「请求私密联系」，不要公开问题细节。</p>
    </details>
  </section>
}
