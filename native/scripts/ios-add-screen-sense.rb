#!/usr/bin/env ruby
# 把螢幕感知接進 iOS 專案（ios/App/App.xcodeproj）。可以重複跑：已經接好的東西不會再加一次。
#
# 什麼時候要跑：只有重新產生 iOS 專案（刪掉 ios/ 再 npx cap add ios）之後。平常 cap sync 不會動到這些設定。
# 需要 Ruby 與 xcodeproj（gem install xcodeproj）；在 Linux 也能跑，不需要 Mac。
#
# 做的事：
#   1. 主 App（App）加入 ScreenSensePlugin.swift、WarmthBridgeViewController.swift、App.entitlements（App Group）
#   2. 共用的 Shared/ScreenShare.swift 同時編進主 App 與擴充
#   3. 新增「螢幕廣播上傳擴充」WarmthBroadcast（RPBroadcastSampleHandler），bundle id ＝ 主 App＋.broadcast
#   4. 主 App 依賴擴充、把擴充放進 PlugIns（Embed Foundation Extensions）
#   5. 建立共用的 App scheme（CI 用 xcodebuild -scheme App）
#   6. 兩個 target 各放一份隱私清單 PrivacyInfo.xcprivacy（Resources）：UserDefaults(suiteName:) 是要說明原因的 API，
#      沒有清單的話 App Store Connect 拒收上傳（ITMS-91053）
require 'xcodeproj'

APP_ID = 'io.github.watermelon0307.warmth'
EXT_NAME = 'WarmthBroadcast'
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
  ref.last_known_file_type = 'text.xml' if ref.path.to_s.end_with?('.xcprivacy')   # Xcode 自己建立隱私清單時也是這樣標
  target.resources_build_phase.add_file_reference(ref, true)
end

# 1. 主 App 的檔案
app_group = project.main_group.children.find { |g| g.respond_to?(:path) && g.path == 'App' } or abort('找不到 App 群組')
%w[ScreenSensePlugin.swift WarmthBridgeViewController.swift].each { |f| add_source(app, ref_in(app_group, f)) }
ref_in(app_group, 'App.entitlements')
add_resource(app, ref_in(app_group, 'PrivacyInfo.xcprivacy'))

# 2. 共用檔案
shared = project.main_group.children.find { |g| g.respond_to?(:path) && g.path == 'Shared' } || project.main_group.new_group('Shared', 'Shared')
share_ref = ref_in(shared, 'ScreenShare.swift')
add_source(app, share_ref)

# 3. 擴充 target
ext = project.targets.find { |t| t.name == EXT_NAME }
unless ext
  ext = project.new_target(:app_extension, EXT_NAME, :ios, IOS, nil, :swift)
end
ext_group = project.main_group.children.find { |g| g.respond_to?(:path) && g.path == EXT_NAME } || project.main_group.new_group(EXT_NAME, EXT_NAME)
add_source(ext, ref_in(ext_group, 'SampleHandler.swift'))
ref_in(ext_group, 'Info.plist')
ref_in(ext_group, "#{EXT_NAME}.entitlements")
add_resource(ext, ref_in(ext_group, 'PrivacyInfo.xcprivacy'))
add_source(ext, share_ref)
# new_target 會自動加一個寫死 SDK 版本路徑的 Foundation.framework（例如 iPhoneOS26.0.sdk），換了 Xcode 就找不到；
# Swift 會自動連結 Foundation，直接拿掉。
ext.frameworks_build_phase.files.dup.each do |bf|
  next unless bf.file_ref && bf.file_ref.path.to_s.end_with?('Foundation.framework')
  ref = bf.file_ref
  ext.frameworks_build_phase.remove_build_file(bf)
  ref.remove_from_project if ref.build_files.empty?
end
project.frameworks_group.recursive_children.select { |g| g.is_a?(Xcodeproj::Project::Object::PBXGroup) && g.children.empty? }.each(&:remove_from_project)
replaykit = project.frameworks_group.files.find { |f| f.path.to_s.end_with?('ReplayKit.framework') }
replaykit ||= project.frameworks_group.new_file('System/Library/Frameworks/ReplayKit.framework', :sdk_root)
ext.frameworks_build_phase.add_file_reference(replaykit, true)

ext.build_configurations.each do |c|
  s = c.build_settings
  s['PRODUCT_BUNDLE_IDENTIFIER'] = "#{APP_ID}.broadcast"
  s['PRODUCT_NAME'] = '$(TARGET_NAME)'
  s['INFOPLIST_FILE'] = "#{EXT_NAME}/Info.plist"
  s['GENERATE_INFOPLIST_FILE'] = 'NO'
  s['CODE_SIGN_ENTITLEMENTS'] = "#{EXT_NAME}/#{EXT_NAME}.entitlements"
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

app.build_configurations.each do |c|
  c.build_settings['CODE_SIGN_ENTITLEMENTS'] = 'App/App.entitlements'
end

# 4. 主 App 依賴擴充並把它嵌進 PlugIns
app.add_dependency(ext) unless app.dependencies.any? { |d| d.target == ext }
embed = app.copy_files_build_phases.find { |p| p.name == 'Embed Foundation Extensions' }
unless embed
  embed = app.new_copy_files_build_phase('Embed Foundation Extensions')
  embed.symbol_dst_subfolder_spec = :plug_ins
end
unless embed.files_references.include?(ext.product_reference)
  bf = embed.add_file_reference(ext.product_reference, true)
  bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
end

project.save

# 5. 共用 scheme：App（會順便建擴充）
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(app)
scheme.set_launch_target(app)
scheme.save_as(proj_path, 'App', true)

puts "已接好：#{app.name} + #{ext.name}（#{APP_ID}.broadcast），App Group group.#{APP_ID}"
