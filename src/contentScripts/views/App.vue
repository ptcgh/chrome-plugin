<script setup lang="ts">
import { useToggle } from '@vueuse/core'
import { onMounted, onUnmounted, ref, watch } from 'vue'
import 'uno.css'

const [show, toggle] = useToggle(false)

// 拖拽相关状态
const isDragging = ref(false)
const position = ref({
  x: window.innerWidth - 80, // 初始位置：右侧
  y: window.innerHeight - 80, // 初始位置：底部
})
let dragOffset = { x: 0, y: 0 }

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

// 监听show变化，重新计算位置
watch(show, (newValue) => {
  if (newValue) {
    // 延迟一下，确保div已经渲染
    setTimeout(calculateDivPosition, 0)
  }
})

// 窗口大小变化时重新计算位置
function handleResize() {
  if (show.value) {
    calculateDivPosition()
  }
}

// 拖拽事件处理
function handleMouseDown(e: MouseEvent) {
  isDragging.value = true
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
}

// 添加全局事件监听
onMounted(() => {
  document.addEventListener('mousemove', handleMouseMove)
  document.addEventListener('mouseup', handleMouseUp)
  window.addEventListener('resize', handleResize)
})

onUnmounted(() => {
  document.removeEventListener('mousemove', handleMouseMove)
  document.removeEventListener('mouseup', handleMouseUp)
  window.removeEventListener('resize', handleResize)
})
</script>

<template>
  <div
    class="fixed z-99999 font-sans select-none leading-1em"
    :style="{ left: `${position.x}px`, top: `${position.y}px` }"
  >
    <button
      ref="buttonRef"
      class="flex w-10 h-10 rounded-full shadow cursor-pointer border-none"
      bg="teal-600 hover:teal-700"
      @click="toggle()"
      @mousedown="handleMouseDown"
    >
      <pixelarticons-power class="block m-auto text-white text-lg" />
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
    >
      <h1 class="text-lg">
        Vitesse WebExt
      </h1>
      <SharedSubtitle />
    </div>
  </div>
</template>
