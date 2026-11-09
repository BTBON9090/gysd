import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'
import App from './App.vue'
import router from './router'
import './styles/tokens.css'
import './styles/onboarding-v2.css'
import './styles/business.css'
import './styles/readability.css'

import { initializeSharedDemo } from './sharedDemo'

const app = createApp(App)
app.use(createPinia())
initializeSharedDemo()
app.use(router)
app.use(ElementPlus, { locale: zhCn })
app.mount('#app')
