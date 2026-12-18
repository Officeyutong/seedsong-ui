感谢委员会的测试和反馈。这次针对首次铸造等待、JoyID 和页面结构做了调整：

- 默认使用测试网 RPC 查询资金、Cluster 和公共铸造授权，不再要求用户先完成浏览器轻节点的历史扫描。浏览器实测的一次完整无签名交易准备耗时约 2.4 秒；这不包含钱包操作、广播和区块确认，也不代表所有网络环境的耗时。纯 P2P 验证仍可在 Settings 中主动选择，首次同步仍可能需要数分钟。这是默认连接方式的调整，并非轻节点同步协议本身被加速了；RPC 模式依赖所选节点提供的链上数据。
- JoyID 报错来自页面的跨源隔离策略切断了弹窗与主窗口的关联。现在 Fast 模式允许钱包弹窗通信，P2P 模式保留轻节点需要的隔离，并使用扩展钱包。已在浏览器打开真实 JoyID 测试网登录页并确认窗口关联正常，仍请委员会使用自己的 Passkey 验证完整登录和签名。
- 主导航缩减为 Create、Collection、Listening room。Ensemble 和 Lineage 收进 Collection，铸造从 Create 的 Mint this DNA 进入，设置和帮助移到右上角；技术说明按需展开，减少重复文字，并修复手机页面横向溢出。

复测路径：打开站点根路径 → 确认 Settings 的连接为 Fast → Create 随机 DNA → Mint this DNA → 连接有足够测试币的 JoyID 钱包 → Prepare 1 record → 核对并签名 → 在 Mint receipts 查询至 committed → Collection 查看唱片。

感谢委员会愿意协助 UI/UX。也欢迎继续反馈哪些操作最难找到、哪些说明仍不清楚，以便进一步简化流程。
