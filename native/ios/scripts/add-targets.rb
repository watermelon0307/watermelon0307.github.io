# 把 Capacitor 的 iOS 範本專案改成餘溫要的樣子（可以重複執行；已經改過的部分會略過）：
#   - 部署目標 iOS 16.0（App Intents 需要）
#   - 主程式：原生外掛、主畫面、「捷徑」動作、一起看的小視窗、共用程式、App Group 權限
#   - 三個擴充：WarmthShare（分享「給 TA 看」）、WarmthBroadcast（螢幕廣播「一起看」）、WarmthWidget（小工具）
#   - 主程式嵌入三個擴充、共用的 App scheme
#
# 用法（只有要重做專案檔時才需要；平常直接用已提交的 project.pbxproj）：
#   gem install xcodeproj
#   ruby native/ios/scripts/add-targets.rb native/ios/App/App.xcodeproj

require 'xcodeproj'

path = ARGV[0] || File.expand_path('../App/App.xcodeproj', __dir__)
project = Xcodeproj::Project.open(path)
BASE_ID = 'io.github.watermelon0307.warmth'
DEPLOY = '16.0'

app = project.targets.find { |t| t.name == 'App' } or abort('找不到 App target')

def group_for(project, name)
  project.main_group.children.find { |g| g.respond_to?(:path) && g.path == name && g.isa == 'PBXGroup' } ||
    project.main_group.new_group(name, name)
end

def file_ref(group, name)
  group.files.find { |f| f.path == name } || group.new_reference(name)
end

def add_sources(target, refs)
  have = target.source_build_phase.files_references
  refs.each { |r| target.source_build_phase.add_file_reference(r, true) unless have.include?(r) }
end

# ---------- 整個專案與主程式 ----------
project.build_configurations.each { |c| c.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = DEPLOY }
app.build_configurations.each do |c|
  s = c.build_settings
  s['IPHONEOS_DEPLOYMENT_TARGET'] = DEPLOY
  s['CODE_SIGN_ENTITLEMENTS'] = 'App/App.entitlements'
  s['SWIFT_VERSION'] = '5.0'
  s['MARKETING_VERSION'] = '1.0'
  s['CURRENT_PROJECT_VERSION'] = '1'
end

app_group = project.main_group.children.find { |g| g.isa == 'PBXGroup' && g.path == 'App' } or abort('找不到 App 群組')
app_files = %w[MainViewController.swift WarmthDevicePlugin.swift BroadcastSheetController.swift WarmthIntents.swift].map { |n| file_ref(app_group, n) }
file_ref(app_group, 'App.entitlements')
shared = group_for(project, 'Shared')
core = file_ref(shared, 'WarmthCore.swift')
kit = file_ref(shared, 'WarmthKit.swift')
add_sources(app, app_files + [core, kit])

# ---------- 三個擴充 ----------
EXTS = [
  { name: 'WarmthShare', suffix: 'Share', sources: %w[ShareViewController.swift], kit: true },
  { name: 'WarmthBroadcast', suffix: 'Broadcast', sources: %w[SampleHandler.swift], kit: true },
  { name: 'WarmthWidget', suffix: 'Widget', sources: %w[WarmthWidget.swift], kit: false },
].freeze

ext_targets = EXTS.map do |e|
  t = project.targets.find { |x| x.name == e[:name] } ||
      project.new_target(:app_extension, e[:name], :ios, DEPLOY, project.products_group, :swift)
  g = group_for(project, e[:name])
  refs = e[:sources].map { |n| file_ref(g, n) }
  file_ref(g, 'Info.plist')
  file_ref(g, "#{e[:name]}.entitlements")
  add_sources(t, refs + [core] + (e[:kit] ? [kit] : []))
  t.build_configurations.each do |c|
    s = c.build_settings
    s['PRODUCT_BUNDLE_IDENTIFIER'] = "#{BASE_ID}.#{e[:suffix]}"
    s['PRODUCT_NAME'] = '$(TARGET_NAME)'
    s['INFOPLIST_FILE'] = "#{e[:name]}/Info.plist"
    s['GENERATE_INFOPLIST_FILE'] = 'NO'
    s['CODE_SIGN_ENTITLEMENTS'] = "#{e[:name]}/#{e[:name]}.entitlements"
    s['CODE_SIGN_STYLE'] = 'Automatic'
    s['SWIFT_VERSION'] = '5.0'
    s['TARGETED_DEVICE_FAMILY'] = '1,2'
    s['IPHONEOS_DEPLOYMENT_TARGET'] = DEPLOY
    s['MARKETING_VERSION'] = '1.0'
    s['CURRENT_PROJECT_VERSION'] = '1'
    s['SKIP_INSTALL'] = 'YES'
    s['APPLICATION_EXTENSION_API_ONLY'] = 'YES'
    s['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks']
    s['SWIFT_ACTIVE_COMPILATION_CONDITIONS'] = c.name == 'Debug' ? 'DEBUG' : ''
  end
  app.add_dependency(t) unless app.dependencies.any? { |d| d.target == t }
  # xcodeproj 會塞一個寫死 SDK 版本路徑的 Foundation.framework；Swift 會自動連結，拿掉免得換 Xcode 版本就找不到
  t.frameworks_build_phase.files.select { |bf| bf.file_ref && bf.file_ref.path.to_s.end_with?('Foundation.framework') }.each(&:remove_from_project)
  t
end
project.files.select { |f| f.path.to_s.end_with?('Foundation.framework') }.each(&:remove_from_project)
project.frameworks_group.recursive_children_groups.select { |g| g.children.empty? }.each(&:remove_from_project)
project.frameworks_group.remove_from_project if project.frameworks_group.children.empty?

# ---------- 主程式嵌入擴充 ----------
embed = app.copy_files_build_phases.find { |p| p.name == 'Embed Foundation Extensions' } ||
        app.new_copy_files_build_phase('Embed Foundation Extensions')
embed.symbol_dst_subfolder_spec = :plug_ins
embed.dst_path = ''
ext_targets.each do |t|
  next if embed.files_references.include?(t.product_reference)
  bf = embed.add_file_reference(t.product_reference, true)
  bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
end

project.save

# ---------- 共用的 App scheme（xcodebuild -scheme App 用；會一起建三個擴充） ----------
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(app)
scheme.set_launch_target(app)
scheme.save_as(path, 'App', true)

puts "完成：#{project.targets.map(&:name).join('、')}"
