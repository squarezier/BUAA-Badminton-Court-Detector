<p align="center"><img src="src/ui/icon.png" width="64" alt="候羽"></p>
<h1 align="center">候羽</h1>
<p align="center">北航羽毛球退订提醒 · BUAA Badminton Court Detector</p>

想和球友每周五晚打两小时？候羽帮你查看北航学院路、沙河两个校区的羽毛球场。你可以找出**同一块场地连续可约的两小时**，点场号制作约球卡，或者等有人退订时收飞书提醒。预约和付款由你在北航官网完成。

## 下载 v3.1.0 · 暮山

浅色看落日与飞鸟，深色看月亮与星光。左下角可以一键切换。陶土色标出提醒时段，灰绿色场号可以点开制作约球卡。[观看 15 秒实机演示](https://github.com/squarezier/BUAA-Badminton-Court-Detector/releases/download/v3.1.0/Houyu-Preview.mp4)

| 电脑 | 下载 | 打开 |
| --- | --- | --- |
| <img src="docs/platforms/apple.svg" width="16" alt=""> Mac · macOS 13 及以上 | [Apple 芯片（M 系列）](https://github.com/squarezier/BUAA-Badminton-Court-Detector/releases/download/v3.1.0/Houyu-macOS-arm64.zip) · [Intel 芯片](https://github.com/squarezier/BUAA-Badminton-Court-Detector/releases/download/v3.1.0/Houyu-macOS-x64.zip) | 解压，打开「候羽」 |
| <img src="docs/platforms/windows.svg" width="16" alt=""> Windows 10 / 11 | [Windows x64](https://github.com/squarezier/BUAA-Badminton-Court-Detector/releases/download/v3.1.0/Houyu-Windows-x64.zip) | 解压整个文件夹，打开 `Houyu.exe` |
| <img src="docs/platforms/linux.svg" width="16" alt=""> Ubuntu 22.04 / 24.04 | [Linux amd64](https://github.com/squarezier/BUAA-Badminton-Court-Detector/releases/download/v3.1.0/Houyu-Linux-amd64.deb) | 安装 DEB，在应用菜单打开「候羽」 |

[版本说明](https://github.com/squarezier/BUAA-Badminton-Court-Detector/releases/tag/v3.1.0) · [SHA-256 校验文件](https://github.com/squarezier/BUAA-Badminton-Court-Detector/releases/download/v3.1.0/Houyu-SHA256SUMS.txt) · [源码包](https://github.com/squarezier/BUAA-Badminton-Court-Detector/releases/download/v3.1.0/Houyu-Source.zip)

升级前，请从菜单栏或托盘退出旧版。已有校区、检查间隔、提醒目标和飞书连接会保留，学校账号需要重新登录。Mac 包为临时签名，尚未公证，Windows 包尚无发布者签名。

## 找一块能连打的场地

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/monitor-dark.png">
  <img src="docs/monitor.png" width="960" alt="学院路空场表。筛选栏有场馆、时段、连打两小时和只看目标，下方绿色数字代表可约的场号。">
</picture>

1. **挑时段。** 按日期、场馆和上午、下午或晚上筛选。想在同一块场地打满两小时，就点 **连打 2 小时**。右侧会显示一块场地的合计价格。
2. **约球友。** 点 **复制场次** 把筛选结果粘贴进群，或点灰绿色场号生成一张 **约球卡**。可以复制图片或另存为 1080 × 1200 的 PNG。图片只在本机生成。
3. **去订场。** 点表格里的场馆名或卡片下的 **官网预约**。如果还没有合适的场地，进入 **提醒目标**，选 **指定日期** 或 **每周重复**，再设置飞书通知。

<p align="center">
  <img src="docs/continuous.png" width="65%" alt="两小时连场示例，后天 18 至 20 点主馆 7 号和 9 号都能连打，每块合计 55 元">
  <img src="docs/invitation.png" width="28%" alt="示例约球卡，含时间、主馆 7 号场、合计费用和核验时刻">
</p>

截图与演示使用离线示例数据。顶部显示整个校区的可约场次，筛选只作用于当前列表。飞书仍按保存的目标逐场判断。**约球卡不能用作预约凭证**，实际余量和价格以北航官网为准。

## 使用手册

### 登录北航

点候羽的 **登录北航**，在学校统一身份认证窗口登录。输入学号密码时，窗口标题应显示 `sso.buaa.edu.cn`。

### 在飞书群里添加机器人

用**电脑上的飞书**打开收提醒的群。还没有合适的群，可以点头像旁的 **＋ → 创建群组**，建一个叫「羽毛球提醒」的群。以后候羽的消息就发到这里。

如果群里已经有自己的自定义机器人，在 **设置 → 群机器人** 里点开它，从第 3 步接着做。

1. 在群聊右上角点 **··· → 设置**，找到 **群机器人**。点 **添加机器人**，在弹出的列表里选 **自定义机器人**。

   <img src="docs/feishu-bot-add.png" width="680" alt="飞书界面示意，从群聊更多菜单进入设置，依次选择群机器人、添加机器人和自定义机器人">

2. 头像可以用默认的。把**机器人名称**填成「候羽」，**描述**填成「羽毛球退订提醒」，然后点 **添加**。群里收到消息时，发消息的就是这个名字。
3. 添加成功后，找到 **Webhook 地址**，点旁边的 **复制**。这串地址告诉候羽要把消息发到哪个群。先切到候羽，打开 **飞书通知**，把刚复制的地址粘贴进 **Webhook** 一栏。

   <img src="docs/feishu-bot-webhook.png" width="640" alt="飞书界面示意，填写机器人名称和描述后点添加，再复制生成的 Webhook 地址。图中地址已省略">

4. 切回飞书看 **安全设置**。如果勾了 **签名校验**，把飞书生成的密钥也复制下来，粘贴到候羽的 **签名密钥** 一栏。没开签名校验就留空。如果群里用了 **自定义关键词**，请把「候羽」加入关键词。最后在飞书点 **完成**，以后修改已有机器人时点 **保存**。

   两个窗口可以并排放，先粘贴地址，再复制密钥，以免第二次复制覆盖第一次。切换时让候羽窗口开着，最小化会清空还没提交的输入。地址和密钥只填在候羽里，别发到群聊或提交到 GitHub。

### 发一条测试消息

回到候羽的 **飞书通知**，点 **连接并测试**。飞书受理后，消息示例旁的纸飞机会飞过一次。打开刚才那个群，看到机器人发来的 **「候羽｜测试提醒」**，就连好了。在共用电脑上可以先勾选 **仅本次使用**，退出候羽后连接就会清除。

<img src="docs/feishu.png" width="760" alt="候羽的飞书通知页，Webhook 在上、签名密钥在下，连接并测试按钮位于表单下方">

<details>
<summary>找不到按钮，或群里没收到测试消息？</summary>

- **找不到「自定义机器人」**　先确认打开的是电脑端的群聊。如果群设置中没有添加入口，请群主或管理员检查这个群的机器人权限。
- **关掉页面后找不到地址**　回到原群的「设置 → 群机器人」，点刚才建的机器人，就能再次查看和复制 Webhook。
- **候羽提示签名或关键词错误**　签名密钥要和这个机器人配套，关键词可填「候羽」。改好后回到候羽再测一次。
- **候羽显示已受理，群里没看到**　先从飞书的群机器人列表确认群名和机器人名。可以点候羽里的「发送测试」，按发送时间在那个群里找。

[飞书帮助中心的群机器人说明](https://www.feishu.cn/hc/zh-CN/articles/360024984973) · [飞书自定义机器人与安全设置](https://open.feishu.cn/document/client-docs/bot-v3/add-custom-bot?lang=zh-CN)

</details>

### 开始监控

打开 **场地监控**，选 **学院路** 或 **沙河**，点 **开始监控**。学院路有主馆和训练馆，沙河综合馆有数字场和 B 区场。查看空场无需先连接飞书。

打开 **提醒目标**，选 **每周重复**、本周五和 **晚场 18–20**，再点 **保存目标**。从选定日期开始，每周五 18:00–20:00 内的退订都符合这个时间条件。也可以手动改起止时间。右侧显示已保存的时间段和下次日期，有匹配时可点 **查看场次**。

<img src="docs/target.png" width="860" alt="每周五 18:00–20:00 重复提醒，右侧显示下次日期与目标内的可约场次">

左下角可选择跟随系统、浅色或深色。窗口较窄或界面放大时，点 **导航与设置** 展开侧栏。打开系统的「减少动态效果」后，切换、筛选和展开约球卡都会立即完成。

等场时让电脑保持唤醒、联网。关掉窗口后，可以从菜单栏或系统托盘里的候羽图标查看当前校区和监控状态。退出候羽后，监控随之停止。

<details>
<summary>看一眼提醒目标怎么填</summary>
<p><img src="docs/target.png" width="760" alt="设置周五 18:00 到 20:00 的提醒目标，右侧显示保存后的时间范围"></p>
</details>

## 飞书里会收到什么？

下面这张示例里，沙河 18:00 可以选 1、B1、B3 号场，19:00 可以选 B2。每行对应一个时段，价格跟在场号后面。

<img src="docs/feishu-card.png" width="510" alt="飞书群消息示例，含两个时段、四个场次和沙河官网预约入口">

第一次查询只记下场地状态。每天早上 7 点放出新场、未付款占位超时，都会刷新空场表。只有观察到原先已预约的场次重新可约，并且符合场馆退订规则，才会发「疑似退订」提醒。检查间隔默认 2 分钟，最短可设为 1 秒，从上轮查完后起算。[场馆规则与常见问题](docs/guide.md)

写给在北航想打球、又总抢不到场的同学。要是候羽帮你约到了一场，欢迎回来点个 ⭐ Star。
