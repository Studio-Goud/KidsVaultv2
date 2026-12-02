require 'json'

# Suri's own Capacitor plugin for the one purchase. It lives in this repository and reaches the app
# as an ordinary npm dependency ("suri-store": "file:native/suri-store"), so `npx cap sync ios` finds
# it, writes `pod 'SuriStore'` into ios/App/Podfile and registers SuriStorePlugin by itself.
# iOS 15 because StoreKit 2 starts there.
package = JSON.parse(File.read(File.join(__dir__, 'package.json')))

Pod::Spec.new do |s|
  s.name = 'SuriStore'
  s.version = package['version']
  s.summary = package['description']
  s.license = package['license']
  s.homepage = 'https://github.com/Studio-Goud/KidsVaultv2'
  s.author = package['author']
  s.source = { :git => package['repository']['url'], :tag => s.version.to_s }
  s.source_files = 'ios/Sources/**/*.swift'
  s.ios.deployment_target = '15.0'
  s.dependency 'Capacitor'
  s.frameworks = 'StoreKit'
  s.swift_version = '5.9'
end
