<script setup lang="ts">
import { useToggle } from '@vueuse/core'
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { sendMessage } from 'webext-bridge/content-script'
import 'uno.css'
import SharedSubtitle from '../../components/SharedSubtitle.vue'

const [show, toggle] = useToggle(false)

// 拖拽相关状态
const isDragging = ref(false)
const hasDragged = ref(false) // 检测是否有实际的拖动发生
const position = ref({
  x: window.innerWidth - 80, // 初始位置：右侧
  y: window.innerHeight - 80, // 初始位置：底部
})
let dragOffset = { x: 0, y: 0 }
let clickStartPos = { x: 0, y: 0 } // 记录点击开始的位置

// 按钮隐藏相关状态
const isHidden = ref(false)
const originalPosition = ref({ ...position.value })
const hideTimer = ref<number | null >(null)
const HIDE_DELAY = 3000 // 3秒自动隐藏

// div位置相关
const divPosition = ref({
  left: 0,
  top: 0,
  direction: 'left', // left 或 right
})
const buttonRef = ref<HTMLElement | null>(null)
const divRef = ref<HTMLElement | null>(null)

// 计算div位置
function calculateDivPosition() {
  if (!buttonRef.value || !divRef.value || !show.value) {
    return
  }

  const buttonRect = buttonRef.value.getBoundingClientRect()
  const divRect = divRef.value.getBoundingClientRect()
  const viewportHeight = window.innerHeight

  // 默认在button左侧
  let direction = 'left'
  let left = buttonRect.left - divRect.width - 8
  let top = buttonRect.top - (divRect.height - buttonRect.height) / 2

  // 检查左侧是否超出视口
  if (left < 0) {
    // 如果左侧不够，显示在右侧
    direction = 'right'
    left = buttonRect.right + 8
  }

  // 检查顶部是否超出视口
  if (top < 0) {
    top = 0
  }
  // 检查底部是否超出视口
  else if (top + divRect.height > viewportHeight) {
    top = viewportHeight - divRect.height
  }

  divPosition.value = { left, top, direction }
}

// 监听show变化，重新计算位置并更新按钮状态
watch(show, (newValue) => {
  if (newValue) {
    // 显示时，取消隐藏状态并清除定时器
    isHidden.value = false
    if (hideTimer.value) {
      clearTimeout(hideTimer.value)
      hideTimer.value = null
    }
    // 延迟一下，确保div已经渲染
    setTimeout(calculateDivPosition, 0)
  }
  else {
    // 隐藏时，启动自动隐藏定时器
    startHideTimer()
  }
})

// 窗口大小变化时重新计算位置
function handleResize() {
  if (show.value) {
    calculateDivPosition()
  }
  else if (isHidden.value) {
    // 如果按钮处于隐藏状态，重新计算隐藏位置
    hideButton()
  }
}

// 鼠标进入按钮事件
function handleMouseEnter() {
  // 清除隐藏定时器
  if (hideTimer.value) {
    clearTimeout(hideTimer.value)
    hideTimer.value = null
  }

  // 显示完整按钮
  if (isHidden.value) {
    isHidden.value = false

    // 只需要完全显示按钮，不需要回到原来的位置
    const viewportWidth = document.documentElement.clientWidth // 可视区域宽度（不包括滚动条）

    // 检查按钮当前是靠左侧还是右侧隐藏
    if (position.value.x < 0) {
      // 靠左侧隐藏，移动到左侧边缘显示完整
      position.value.x = 0
    }
    else if (position.value.x > viewportWidth - 40) {
      // 靠右侧隐藏，移动到右侧边缘显示完整
      position.value.x = viewportWidth - 40
    }

    // 保存当前显示位置作为新的原始位置
    originalPosition.value = { ...position.value }
  }
}

// 鼠标离开按钮事件
function handleMouseLeave() {
  // 当show为false时，设置3秒后隐藏的定时器
  if (!show.value) {
    startHideTimer()
  }
}

// 启动隐藏定时器
function startHideTimer() {
  // 清除之前的定时器
  if (hideTimer.value) {
    clearTimeout(hideTimer.value)
  }

  // 设置新的3秒定时器
  hideTimer.value = window.setTimeout(() => {
    hideButton()
    hideTimer.value = null
  }, HIDE_DELAY)
}

// 隐藏按钮到边缘
function hideButton() {
  if (isHidden.value || show.value) {
    return
  }

  isHidden.value = true

  // 保存原始位置
  originalPosition.value = { ...position.value }

  // 计算隐藏位置（只水平移动到边缘并隐藏一半）
  const buttonHalfSize = 20 // 按钮宽度的一半（因为w-10=40px）
  const viewportWidth = document.documentElement.clientWidth // 可视区域宽度（不包括滚动条）

  // 优先移动到右侧边缘
  if (originalPosition.value.x + 40 > viewportWidth / 2) {
    position.value.x = viewportWidth - buttonHalfSize
  }
  else {
    // 否则移动到左侧边缘
    position.value.x = -buttonHalfSize
  }

  // 保持垂直位置不变
  position.value.y = originalPosition.value.y
}

// 拖拽事件处理
function handleMouseDown(e: MouseEvent) {
  isDragging.value = true
  hasDragged.value = false
  clickStartPos = { x: e.clientX, y: e.clientY }
  dragOffset = {
    x: e.clientX - position.value.x,
    y: e.clientY - position.value.y,
  }

  // 阻止文本选择
  document.body.style.userSelect = 'none'
}

function handleMouseMove(e: MouseEvent) {
  if (!isDragging.value)
    return

  // 计算移动距离
  const moveDistance = Math.sqrt(
    (e.clientX - clickStartPos.x) ** 2
    + (e.clientY - clickStartPos.y) ** 2,
  )

  // 如果移动距离超过5像素，标记为有实际拖动
  if (moveDistance > 5) {
    hasDragged.value = true
  }

  position.value = {
    x: e.clientX - dragOffset.x,
    y: e.clientY - dragOffset.y,
  }

  // 如果div显示，实时更新位置
  if (show.value) {
    calculateDivPosition()
  }
}

function handleMouseUp() {
  isDragging.value = false
  document.body.style.userSelect = ''

  // 拖拽结束后重新计算位置
  if (show.value) {
    calculateDivPosition()
  }

  // 重置拖动标志，准备下一次交互
  // 注意：这里不需要立即重置hasDragged，因为点击事件可能还没触发
  // hasDragged会在自定义点击处理函数中重置
}

// 自定义点击处理函数
function handleClick(e: MouseEvent) {
  // 如果没有拖动发生，才切换show的值
  if (!hasDragged.value) {
    toggle()
  }
  // 无论如何都重置拖动标志
  hasDragged.value = false
  // 阻止事件冒泡，避免触发handleClickOutside
  e.stopPropagation()
}

// 点击外部区域关闭div
function handleClickOutside(e: MouseEvent) {
  if (!show.value)
    return

  const target = e.target as HTMLElement
  const isClickedInside = buttonRef.value?.contains(target) || divRef.value?.contains(target)

  if (!isClickedInside) {
    show.value = false
  }
}

// 打开side panel

const tips = ref('')

async function openSidePanel() {
  try {
    const res = await sendMessage(
      'open-side-panel',
      { action: 'open' },
      'background',
    )
    if (res.status === 'need_click_icon') {
      tips.value = res.message
      // 通知background高亮扩展图标
      sendMessage('highlight-icon', {}, 'background')
      // 可选：自动聚焦到扩展图标区域（提升用户体验）

      await new Promise(resolve => setTimeout(resolve, 500))
      // eslint-disable-next-line no-alert
      alert('请点击浏览器右上角的扩展图标完成操作')
    }
  }
  catch (error) {
    console.error('发送消息失败：', error)
    tips.value = '操作失败，请重试'
  }
}

// 添加全局事件监听
onMounted(() => {
  document.addEventListener('mousemove', handleMouseMove)
  document.addEventListener('mouseup', handleMouseUp)
  document.addEventListener('click', handleClickOutside)
  window.addEventListener('resize', handleResize)

  // 初始化时，如果show为false，启动自动隐藏定时器
  if (!show.value) {
    startHideTimer()
  }
})

onUnmounted(() => {
  document.removeEventListener('mousemove', handleMouseMove)
  document.removeEventListener('mouseup', handleMouseUp)
  document.removeEventListener('click', handleClickOutside)
  window.removeEventListener('resize', handleResize)

  // 清理定时器
  if (hideTimer.value) {
    clearTimeout(hideTimer.value)
    hideTimer.value = null
  }
})
</script>

<template>
  <div
    class="fixed z-99999 font-sans select-none leading-1em"
    :style="{ left: `${position.x}px`, top: `${position.y}px` }"
  >
    <button
      ref="buttonRef"
      class="flex w-10 h-10 rounded-full shadow cursor-pointer border-none transition-all duration-300"
      bg="teal-600 hover:teal-700"
      @click="handleClick($event)"
      @mousedown="handleMouseDown"
      @mouseenter="handleMouseEnter"
      @mouseleave="handleMouseLeave"
    >
      <svg t="1731757557572" class="icon" width="32" height="32" viewBox="0 0 1024 1024" version="1.1" xmlns="http://www.w3.org/2000/svg" p-id="1317">
        <path d="M200 935.744a39.517867 39.517867 0 0 1-14.122667-7.185067c-12.906667-10.295467-18.602667-27.2896-14.741333-43.4688a1295.863467 1295.863467 0 0 0 17.207467-520c-5.6448-33.216 0.418133-66.760533 17.5488-96.443733 17.156267-29.563733 43.498667-51.648 75.656533-60.497067h0.008533l417.591467-114.24c66.0352-19.434667 144.533333 49.792 162.602667 156.258134a1978.666667 1978.666667 0 0 1 27.144533 397.806933c-3.4432 107.592533-71.6928 186.248533-139.758933 176.008533l-64.823467-8.494933c-22.203733-3.042133-36.8768-29.952-33.8944-60.1984 3.008-30.2336 22.664533-53.713067 45.038933-52.343467 21.7472 1.463467 43.485867 2.922667 65.233067 4.3776 24.170667 1.783467 45.969067-26.0096 47.133867-62.007466a1897.941333 1897.941333 0 0 0-26.030934-381.499734c-6.062933-35.618133-31.466667-60.3136-55.168-55.2576l-424.0128 87.466667c-11.4176 2.363733-21.1584 9.570133-27.6096 20.078933-6.4512 10.530133-8.802133 22.993067-6.698666 35.345067a1377.0368 1377.0368 0 0 1 2.346666 449.117867 1341.696 1341.696 0 0 0 118.4512-104.448c8.251733-8.1792 18.862933-12.475733 29.602134-11.758934l293.009066 19.6736c22.340267 1.365333 38.839467 28.650667 35.639467 60.842667-3.1744 32.200533-24.704 55.765333-46.882133 52.7232l-274.5216-35.972267c-62.229333 57.1136-127.6544 106.965333-194.973867 149.384534-9.629867 6.071467-20.8 7.522133-30.976 4.731733z" p-id="1318" fill="white" />
        <path d="M635.733333 488.533333m-59.733333 0a59.733333 59.733333 0 1 0 119.466667 0 59.733333 59.733333 0 1 0-119.466667 0Z" p-id="1319" fill="white" />
        <path d="M460.864 507.733333m-50.133333 0a50.133333 50.133333 0 1 0 100.266666 0 50.133333 50.133333 0 1 0-100.266666 0Z" p-id="1320" fill="white" />
      </svg>
      <!-- <pixelarticons-power class="block m-auto text-white text-lg" /> -->
    </button>
    <div
      v-show="show"
      ref="divRef"
      name="msg-dlg"
      class="fixed bg-white text-gray-800 rounded-lg shadow w-max h-min"
      p="x-4 y-2"
      transition="opacity duration-300"
      :class="show ? 'opacity-100' : 'opacity-0'"
      :style="{
        left: `${divPosition.left}px`,
        top: `${divPosition.top}px`,
      }"
      @click="(e) => { e.stopPropagation(); }"
    >
      <h1 class="text-lg">
        Chrome-Plugin
      </h1>
      <SharedSubtitle />
      <button
        class="mt-3 px-4 py-2 bg-teal-600 text-white rounded hover:bg-teal-700 transition-colors"
        @click="openSidePanel"
      >
        打开侧边面板
      </button>
    </div>
  </div>
</template>
