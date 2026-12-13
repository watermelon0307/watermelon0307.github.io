#!/usr/bin/env ruby
# 把「這台手機」（WarmthDevice 外掛、「捷徑」動作、分享擴充、小工具）接進 iOS 專案（ios/App/App.xcodeproj）。
# 可以重複跑：已經接好的東西不會再加一次。照 ios-add-screen-sense.rb 的做法，兩支各管各的，先跑螢幕感知那支再跑這支。
#
# 什麼時候要跑：只有重新產生 iOS 專案（刪掉 ios/ 再 npx cap add ios）之後。平常 cap sync 不會動到這些設定。
# 需要 Ruby 與 xcodeproj（gem install xcodeproj）；在 Linux 也能跑，不需要 Mac。
#
# 做的事：
#   1. 主 App（App）加入 WarmthDevicePlugin.swift（原生外掛 WarmthDevice）、WarmthIntents.swift（App Intents：「捷徑」裡的
#      問 TA、把畫面給 TA 看、打開聊天、放下手機計時），以及共用的 Shared/WarmthCore.swift、Shared/WarmthKit.swift
#   2. 新增「分享擴充」WarmthShare（分享選單的「給 TA 看」），bundle id ＝ 主 App＋.share
#   3. 新增「小工具」WarmthWidget（WidgetKit），bundle id ＝ 主 App＋.widget
#   4. 兩個擴充都用 App Group group.io.github.watermelon0307.warmth（跟螢幕廣播同一個），各放一份隱私清單 PrivacyInfo.xcprivacy
#   5. 主 App 依賴兩個擴充、把它們放進 PlugIns（跟螢幕廣播擴充同一個 Embed Foundation Extensions）
#   6. 螢幕廣播擴充（WarmthBroadcast，ios-add-screen-sense.rb 建的）也編進 Shared/WarmthCore.swift：
#      ScreenShare.swift 用其中的 WarmthGroup 決定 App Group 名字（SideStore／AltStore 重簽後會改名，主 App 與擴充要一致）
require 'xcodeproj'

APP_ID = 'io.github.watermelon0307.warmth'
IOS = '16.0'

root = File.expand_path('../ios/App', __dir__)
proj_path = File.join(root, 'App.xcodeproj')
project = Xcodeproj::Project.open(proj_path)
app = project.targets.find { |t| t.name == 'App' } or abort('找不到 App target')

def ref_in(group, path)
  group.files.find { |f| f.path == path } || group.new_reference(path)
end

def add_source(target, ref)
  target.source_build_phase.add_file_reference(ref, true)
end

def add_resource(target, ref)
  ref.last_known_file_type = 'text.xml' if ref.path.to_s.end_with?('.xcprivacy')
  target.resources_build_phase.add_file_reference(ref, true)
end

def group_named(project, name)
  project.main_group.children.find { |g| g.respond_to?(:path) && g.path == name } || project.main_group.new_group(name, name)
end

# 1. 主 App 的檔案＋共用檔案
app_group = project.main_group.children.find { |g| g.respond_to?(:path) && g.path == 'App' } or abort('找不到 App 群組')
%w[WarmthDevicePlugin.swift WarmthIntents.swift PerceptPlugin.swift].each { |f| add_source(app, ref_in(app_group, f)) }
shared = group_named(project, 'Shared')
core = ref_in(shared, 'WarmthCore.swift')
kit = ref_in(shared, 'WarmthKit.swift')
[core, kit].each { |r| add_source(app, r) }

# 2、3. 兩個擴充
EXTS = [
  { name: 'WarmthShare', suffix: 'share', sources: %w[ShareViewController.swift], kit: true },
  { name: 'WarmthWidget', suffix: 'widget', sources: %w[WarmthWidget.swift], kit: false },
].freeze

embed = app.copy_files_build_phases.find { |p| p.name == 'Embed Foundation Extensions' }
unless embed
  embed = app.new_copy_files_build_phase('Embed Foundation Extensions')
  embed.symbol_dst_subfolder_spec = :plug_ins
end

EXTS.each do |e|
  ext = project.targets.find { |t| t.name == e[:name] } || project.new_target(:app_extension, e[:name], :ios, IOS, nil, :swift)
  g = group_named(project, e[:name])
  e[:sources].each { |f| add_source(ext, ref_in(g, f)) }
  ref_in(g, 'Info.plist')
  ref_in(g, "#{e[:name]}.entitlements")
  add_resource(ext, ref_in(g, 'PrivacyInfo.xcprivacy'))
  add_source(ext, core)
  add_source(ext, kit) if e[:kit]
  # new_target 會自動加一個寫死 SDK 版本路徑的 Foundation.framework，換了 Xcode 就找不到；Swift 會自動連結，拿掉
  ext.frameworks_build_phase.files.dup.each do |bf|
    next unless bf.file_ref && bf.file_ref.path.to_s.end_with?('Foundation.framework')
    ref = bf.file_ref
    ext.frameworks_build_phase.remove_build_file(bf)
    ref.remove_from_project if ref.build_files.empty?
  end
  ext.build_configurations.each do |c|
    s = c.build_settings
    s['PRODUCT_BUNDLE_IDENTIFIER'] = "#{APP_ID}.#{e[:suffix]}"
    s['PRODUCT_NAME'] = '$(TARGET_NAME)'
    s['INFOPLIST_FILE'] = "#{e[:name]}/Info.plist"
    s['GENERATE_INFOPLIST_FILE'] = 'NO'
    s['CODE_SIGN_ENTITLEMENTS'] = "#{e[:name]}/#{e[:name]}.entitlements"
    s['CODE_SIGN_STYLE'] = 'Automatic'
    s['IPHONEOS_DEPLOYMENT_TARGET'] = IOS
    s['SWIFT_VERSION'] = '5.0'
    s['TARGETED_DEVICE_FAMILY'] = '1,2'
    s['SKIP_INSTALL'] = 'YES'
    s['APPLICATION_EXTENSION_API_ONLY'] = 'YES'
    s['MARKETING_VERSION'] = '1.0'
    s['CURRENT_PROJECT_VERSION'] = '1'
    s['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks']
    s['SWIFT_ACTIVE_COMPILATION_CONDITIONS'] = c.name == 'Debug' ? 'DEBUG' : ''
  end
  app.add_dependency(ext) unless app.dependencies.any? { |d| d.target == ext }
  unless embed.files_references.include?(ext.product_reference)
    bf = embed.add_file_reference(ext.product_reference, true)
    bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
  end
end
# 6. 螢幕廣播擴充也要 WarmthCore.swift（ScreenShare 的 App Group 名字）
broadcast = project.targets.find { |t| t.name == 'WarmthBroadcast' } or abort('找不到 WarmthBroadcast：先跑 ios-add-screen-sense.rb')
add_source(broadcast, core)

project.frameworks_group.recursive_children.select { |g| g.is_a?(Xcodeproj::Project::Object::PBXGroup) && g.children.empty? }.each(&:remove_from_project)

project.save
puts "已接好：#{app.name} + #{EXTS.map { |e| e[:name] }.join('、')}（#{APP_ID}.share／.widget），App Group group.#{APP_ID}"
