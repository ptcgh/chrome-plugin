import { onMessage, sendMessage } from 'webext-bridge/background'
import type { Tabs } from 'webextension-polyfill'
import browser from 'webextension-polyfill'

// only on dev mode
if (import.meta.hot) {
  // @ts-expect-error for background HMR
  import('/@vite/client')
  // load latest content script
  import('./contentScriptHMR')
}

async function checkSidePanelSupport() {
  if (!browser.sidePanel) {
    console.error('sidePanel API不可用，请检查：')
    console.error('- Chrome版本是否≥114')
    console.error('- Manifest是否为V3且配置了sidePanel权限')
    console.error('- 扩展是否已重新加载')
    return false
  }
  return true
}
browser.runtime.onInstalled.addListener((): void => {
  // eslint-disable-next-line no-console
  console.log('Extension installed')
})

browser.runtime.onInstalled.addListener(async () => {
  // 等待100ms确保API加载完成（兜底方案）
  const isSupported = await checkSidePanelSupport()
  if (isSupported) {
    // 初始化sidePanel配置
    await browser.sidePanel.setOptions({
      tabId: null, // null表示所有标签页都可访问
      enabled: true,
    })
    // to toggle the sidepanel with the action button in chromium:
    await browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
      .catch((error: unknown) => console.error(error))

    // // 监听sidePanel打开/关闭事件（用于调试/额外逻辑）
    // await browser.sidePanel.onOpened.addListener((tabId) => {
    //   console.log('侧边栏已显示在标签页：', tabId)
    // })

    // await browser.sidePanel.onClosed.addListener((tabId) => {
    //   console.log('侧边栏已隐藏在标签页：', tabId)
    // })
  }
})

// 存储需要打开侧边栏的tabId（由contentScripts传递）
let targetTabId: number | null = null

// 监听contentScripts的消息，仅存储tabId，不直接打开sidePanel
onMessage('open-side-panel', async (message) => {
  if (message.sender.tabId) {
    targetTabId = message.sender.tabId
    // 告诉contentScripts：请引导用户点击扩展图标
    return {
      status: 'need_click_icon',
      message: '请点击浏览器右上角的扩展图标以打开侧边栏',
    }
  }
  return { status: 'error', message: '无法获取标签页ID' }
})

// 监听扩展图标点击（这是合规的用户手势）
browser.action.onClicked.addListener(async (tab) => {
  if (targetTabId && targetTabId === tab.id) {
    // 此时在用户点击图标的链路中，调用open不会报错
    await browser.sidePanel.open({ tabId: tab.id })
    targetTabId = null // 重置
  }
  else {
    // 非目标标签页，默认打开
    await browser.sidePanel.open({ tabId: tab.id })
  }
})

// 可选：设置扩展图标在目标标签页高亮
onMessage('highlight-icon', async (message) => {
  if (message.sender.tabId) {
    // browser.action.setIcon({
    //   tabId: message.sender.tabId,
    //   path: { 16: '/assets/logo.svg' }, // 使用现有的SVG图标作为高亮图标
    // })
  }
})
let previousTabId = 0

// communication example: send previous tab title from background page
// see shim.d.ts for type declaration
browser.tabs.onActivated.addListener(async ({ tabId }) => {
  if (!previousTabId) {
    previousTabId = tabId
    return
  }

  let tab: Tabs.Tab

  try {
    tab = await browser.tabs.get(previousTabId)
    previousTabId = tabId
  }
  catch {
    return
  }

  // eslint-disable-next-line no-console
  console.log('previous tab', tab)
  sendMessage('tab-prev', { title: tab.title }, { context: 'content-script', tabId })
})

onMessage('get-current-tab', async () => {
  try {
    const tabs = await browser.tabs.query({
      active: true,
      currentWindow: true,
    })
    return tabs[0]
  }
  catch {
    return undefined
  }
})
