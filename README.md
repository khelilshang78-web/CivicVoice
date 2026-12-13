---
title: CivicVoice
sdk: docker
app_port: 7860
models:
  - FunAudioLLM/SenseVoiceSmall
---

# CivicVoice 粤政导航

高中「公共政策 + Tech」课程概念原型。展示首页提供普通话、粤语口语和 English 界面；`/demo` 提供真实语音识别、可编辑转写、分地区候选服务、必要追问、官方来源、拒答和开发集评测。

源码：[GitHub / CivicVoice](https://github.com/khelilshang78-web/CivicVoice)。

## 运行

- `/`：虚构语音情境展示，不是真实识别结果。
- `/demo`：真实工具，支持浏览器录音和不超过 30 秒的 PCM WAV 上传。
- 当前 Windows 开发机可运行 `start.bat`。`.venv` 与 `D:\civicvoice-cache` 是本机依赖，不包含在 Git 仓库中。
- `Dockerfile` 用于 Hugging Face Docker Space，服务监听 `0.0.0.0:7860`，不需要 Windows 路径联接或 GPU。

公网版本由当前 CivicVoice 服务临时处理音频，应用默认不保留音频。请只使用虚构内容，不要输入真实身份证号、电话、地址、病历或其他个人资料。公开部署不是政府服务，也不构成生产上线或隐私认证。

## 范围

当前只包含香港与中国内地共四个证件服务条目、12 张虚构开发情境卡和虚构档案。规则语义层不是通用大模型；开发集结果不能外推为真实市民准确率。系统不作资格审批、预约或最终决定。

## 模型、来源与许可

- ASR：[FunAudioLLM/SenseVoiceSmall](https://huggingface.co/FunAudioLLM/SenseVoiceSmall)，固定模型版本为 `3847d57b6bdf2dd8875cb1508d2af43d80a16bf7`。
- 框架：[FunASR](https://github.com/modelscope/FunASR)。模型权重使用 [FunASR Model Open Source License Agreement 1.1](https://github.com/modelscope/FunASR/blob/main/MODEL_LICENSE)，协议版权方为 Alibaba Group；使用时须保留来源、作者和模型名称。
- 政策候选附官方来源、更新时间与检索日期，不用模型编造政策。
- EB Garamond 字体按 SIL Open Font License 使用，许可证见 `static/fonts/OFL.txt`。
- 项目代码未另行指定开源许可证。

公开仓库不包含模型权重、依赖环境、个人凭据或评审缓存。
