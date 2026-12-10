import Foundation

/// Product IDs for EUNACOM Apple In-App Purchases and Subscriptions.
public enum EUNACOMProducts {
    public static let monthly = "cl.eunacom.subscription.monthly"
    public static let semestral = "cl.eunacom.subscription.semestral"
    public static let annual = "cl.eunacom.subscription.annual"
    public static let lifetimeFounder = "cl.eunacom.iap.founder.lifetime"
    
    public static let allSubscriptionIDs: Set<String> = [
        monthly,
        semestral,
        annual,
        lifetimeFounder
    ]
    
    public struct PlanInfo: Identifiable {
        public let id: String
        public let title: String
        public let subtitle: String
        public let priceString: String
        public let period: String
        public let isPopular: Bool
        public let savingsBadge: String?
        public let features: [String]
    }
    
    // Modo 100% gratuito: no hay planes de pago ni compras in-app.
    // Todo el contenido (clases, banco, simulacros, biblioteca) es libre.
    public static let defaultPlans: [PlanInfo] = []
}
