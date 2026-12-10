import SwiftUI

/// Local build: every section is already unlocked. This screen only confirms that.
public struct PaywallView: View {
    @Environment(\.dismiss) private var dismiss
    @State private var authManager = AuthManager.shared

    public init() {}

    public var body: some View {
        NavigationStack {
            VStack(spacing: 20) {
                Image(systemName: "checkmark.seal.fill")
                    .font(.system(size: 56))
                    .foregroundStyle(EUNACOMColor.primaryTeal)
                Text("Acceso completo")
                    .font(.title.bold())
                Text("Esta compilación local incluye clases, banco, simulacros y biblioteca sin pago, sin cuenta y sin límite de uso.")
                    .font(.body)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                Button {
                    authManager.setPremiumTier("local")
                    AppState.shared.showPaywall = false
                    dismiss()
                } label: {
                    Text("Continuar")
                        .font(.headline)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 14)
                }
                .buttonStyle(.borderedProminent)
                .tint(EUNACOMColor.primaryTeal)
            }
            .padding(28)
            .navigationTitle("EUNACOM")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cerrar") {
                        AppState.shared.showPaywall = false
                        dismiss()
                    }
                }
            }
        }
        .presentationDetents([.medium])
    }
}
