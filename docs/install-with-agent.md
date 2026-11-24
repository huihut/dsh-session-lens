# Install with an agent

## English

Send this message to any agent that has terminal access to your computer:

> Please install the DSH plugin **Session Lens**: clone `https://github.com/huihut/dsh-session-lens.git` to `~/dsh-session-lens`, run `dsh plugin --profile desktop add ~/dsh-session-lens`, and remind me to restart DSH Desktop when it is done.

The agent should:

1. Clone the repository to `~/dsh-session-lens`.
2. Run `dsh plugin --profile desktop add ~/dsh-session-lens` (or the bundled CLI path if `dsh` is not on `PATH`).
3. Tell you to restart DSH Desktop.
4. After restart, open **Session Lens / 会话透镜** from the right sidebar or the conversation-header search button.

## 中文

把下面这句话发给任意有终端权限的 Agent：

> 请帮我安装 DSH 插件「会话透镜」：把 `https://github.com/huihut/dsh-session-lens.git` 克隆到 `~/dsh-session-lens`，运行 `dsh plugin --profile desktop add ~/dsh-session-lens`，安装完成后提醒我重启 DSH Desktop。

Agent 应完成：

1. 克隆仓库到 `~/dsh-session-lens`。
2. 执行 `dsh plugin --profile desktop add ~/dsh-session-lens`（若 `dsh` 不在 `PATH`，使用 DSH 自带 CLI）。
3. 提醒你重启 DSH Desktop。
4. 重启后，从右侧栏或会话标题栏的搜索按钮打开 **会话透镜 / Session Lens**。

## Bundled CLI path

```bash
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" \
  plugin --profile desktop add ~/dsh-session-lens
```
