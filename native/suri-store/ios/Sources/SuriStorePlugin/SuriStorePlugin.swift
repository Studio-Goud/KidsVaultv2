import Foundation
import Capacitor
import StoreKit

/// The one purchase in Suri, through StoreKit 2 and nothing else.
///
/// One non-consumable, `com.studiogoud.suri.full`: bought once, everything opens, for good, and with
/// Family Sharing for the whole family (the owner's decision of 2026-12-02, docs/decisions.md).
/// StoreKit 2 checks the signed transaction on the phone itself, so there is no server of ours and
/// nobody else's in between: rule 1 in CLAUDE.md, and guideline 1.3 for the Kids category.
///
/// The JavaScript side is `src/platform/store.ts`. Four calls and one event:
///   product()  -> { exists, displayPrice? }   the price in the parent's own currency
///   purchase() -> { owned, cancelled?, pending? }
///   restore()  -> { owned, synced }           AppStore.sync(), then the entitlement
///   owned()    -> { owned }                   verified current entitlements only
///   "ownedChanged" { owned }                  Ask to Buy approved, Family Sharing, a refund
@objc(SuriStorePlugin)
public class SuriStorePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SuriStorePlugin"
    public let jsName = "SuriStore"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "product", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "owned", returnType: CAPPluginReturnPromise)
    ]

    /// The product in App Store Connect; docs/appstore.md says how it is set up there.
    static let productId = "com.studiogoud.suri.full"

    private enum StoreError: Error {
        case failedVerification
    }

    private var updates: Task<Void, Never>?

    /// Listen for transactions that arrive outside a purchase on this screen: a parent approving an
    /// "Ask to Buy" later, a purchase by someone else in the family, a refund. Apple asks for this to
    /// start as the app starts, or such a transaction can be missed; Capacitor loads its plugins
    /// when the bridge starts, which is as the app starts.
    @objc override public func load() {
        updates = Task.detached { [weak self] in
            for await result in StoreKit.Transaction.updates {
                if case .verified(let transaction) = result {
                    await transaction.finish()
                }
                let has = await SuriStorePlugin.isOwned()
                self?.notifyListeners("ownedChanged", data: ["owned": has])
            }
        }
    }

    deinit {
        updates?.cancel()
    }

    @objc public func product(_ call: CAPPluginCall) {
        Task {
            do {
                if let product = try await SuriStorePlugin.find() {
                    call.resolve(["exists": true, "displayPrice": product.displayPrice])
                } else {
                    call.resolve(["exists": false])
                }
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc public func purchase(_ call: CAPPluginCall) {
        Task {
            do {
                guard let product = try await SuriStorePlugin.find() else {
                    call.reject("The product was not found in the App Store.")
                    return
                }
                let result = try await product.purchase()
                switch result {
                case .success(let verification):
                    let transaction = try SuriStorePlugin.checkVerified(verification)
                    await transaction.finish()
                    call.resolve(["owned": transaction.revocationDate == nil])
                case .userCancelled:
                    let has = await SuriStorePlugin.isOwned()
                    call.resolve(["owned": has, "cancelled": true])
                case .pending:
                    // Ask to Buy, or a payment that needs another step: the answer comes later,
                    // through Transaction.updates and the "ownedChanged" event
                    call.resolve(["owned": false, "pending": true])
                @unknown default:
                    let has = await SuriStorePlugin.isOwned()
                    call.resolve(["owned": has])
                }
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc public func restore(_ call: CAPPluginCall) {
        Task {
            var synced = true
            do {
                try await AppStore.sync()
            } catch {
                // cancelled at the Apple ID prompt, or no network: say what is known anyway
                synced = false
            }
            let has = await SuriStorePlugin.isOwned()
            call.resolve(["owned": has, "synced": synced])
        }
    }

    @objc public func owned(_ call: CAPPluginCall) {
        Task {
            let has = await SuriStorePlugin.isOwned()
            call.resolve(["owned": has])
        }
    }

    private static func find() async throws -> StoreKit.Product? {
        return try await StoreKit.Product.products(for: [productId]).first
    }

    /// Only a transaction whose signature StoreKit could check counts; anything else is refused.
    private static func checkVerified(_ result: VerificationResult<StoreKit.Transaction>) throws -> StoreKit.Transaction {
        switch result {
        case .unverified:
            throw StoreError.failedVerification
        case .verified(let transaction):
            return transaction
        }
    }

    /// Whether the purchase is owned now: the verified current entitlements, which include a
    /// purchase shared through Family Sharing and leave out one that was refunded.
    private static func isOwned() async -> Bool {
        for await result in StoreKit.Transaction.currentEntitlements {
            if case .verified(let transaction) = result,
               transaction.productID == productId,
               transaction.revocationDate == nil {
                return true
            }
        }
        return false
    }
}
