local wezterm = require('wezterm')

local tabline =
  wezterm.plugin.require('https://github.com/michaelbrusegard/tabline.wez')

local M = {}

-- remote-session marker --------------------------------------------------
-- shiny badge shown in the status bar whenever the active pane lives on a
-- remote mux domain (e.g. the tower 'langoliers' over the wezterm ssh mux).
-- returns '' for local/unix domains, so the badge simply vanishes at home.
local remoteBadgeBg = '#ff5555' -- Dracula red: unmissable
local remoteBadgeFg = '#1c1c1c' -- near-black text on the red
local remoteIcon = wezterm.nerdfonts.cod_remote
  or wezterm.nerdfonts.md_ssh
  or ''
local function remoteMarker(window)
  local domain = window:active_pane():get_domain_name()
  local is_remote = domain == 'langoliers' or domain:lower():find('^ssh') ~= nil
  if not is_remote then
    return ''
  end
  return ' ' .. remoteIcon .. '  REMOTE · ' .. domain .. ' '
end

-- git branch -----------------------------------------------------------
-- branch of the tab's active pane, sent by zsh as user var GIT_BRANCH (precmd
-- hook in ~/.config/zsh/.zshrc). '' outside a repo, so it takes no space.
local branchMaxLength = 25 -- includes the trailing '…'
local branchIcon = wezterm.nerdfonts.dev_git_branch or ''
local function gitBranch(tab)
  local branch = (tab.active_pane.user_vars or {}).GIT_BRANCH or ''
  if branch == '' then
    return ''
  end
  if utf8.len(branch) > branchMaxLength then
    branch = branch:sub(1, utf8.offset(branch, branchMaxLength) - 1) .. '…'
  end
  return branchIcon .. ' ' .. branch .. ' '
end

M.setup = function(config)
  tabline.setup({
    options = {
      icons_enabled = true,
      -- theme = 'Catppuccin Mocha',
      theme = 'Dracula',
      tabs_enabled = true,
      theme_overrides = {},
      section_separators = '',
      component_separators = '',
      tab_separators = '',
    },
    sections = {
      -- tabline_a = { 'workspace' },
      tabline_a = {
        -- shiny remote marker: bright-red badge when on a remote mux domain,
        -- empty (so it disappears) when local. ResetAttributes restores the
        -- section styling before 'workspace' renders.
        { Background = { Color = remoteBadgeBg } },
        { Foreground = { Color = remoteBadgeFg } },
        { Attribute = { Intensity = 'Bold' } },
        remoteMarker,
        'ResetAttributes',
        'workspace',
      },
      tabline_b = { '' },
      tabline_c = { '' },
      tab_active = {
        'index',
        { 'zoomed', padding = 0 },
        { 'cwd', max_length = 20, padding = { left = 0, right = 1 } },
        gitBranch,
        { 'process', padding = { left = 0, right = 1 } },
      },
      tab_inactive = {
        'index',
        { 'cwd', max_length = 20, padding = { left = 0, right = 1 } },
        gitBranch,
        { 'process', padding = { left = 0, right = 1 } },
      },
      tabline_x = {},
      tabline_y = { { 'ram', throttle = 5 }, { 'cpu', throttle = 5 } },
      tabline_z = { 'domain' },
    },
    extensions = {},
  })

  tabline.apply_to_config(config)
end

return M
