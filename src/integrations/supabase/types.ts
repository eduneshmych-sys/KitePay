export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      integration_partners: {
        Row: {
          approved_by: string | null
          created_at: string
          display_name: string
          id: string
          rate_limit_per_minute: number
          slug: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          created_at?: string
          display_name: string
          id?: string
          rate_limit_per_minute?: number
          slug: string
          status?: string
          updated_at?: string
        }
        Update: {
          approved_by?: string | null
          created_at?: string
          display_name?: string
          id?: string
          rate_limit_per_minute?: number
          slug?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      ledger_accounts: {
        Row: {
          account_kind: string
          code: string
          created_at: string
          currency: string
          id: string
          user_id: string | null
          wallet_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_kind: string
          code: string
          created_at?: string
          currency: string
          id?: string
          user_id?: string | null
          wallet_id?: string | null
        }
        Update: {
          account_kind?: string
          code?: string
          created_at?: string
          currency?: string
          id?: string
          user_id?: string | null
          wallet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ledger_accounts_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_entries: {
        Row: {
          account_id: string
          amount: number
          created_at: string
          currency: string
          entry_side: string
          id: string
          ledger_transaction_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount: number
          created_at?: string
          currency: string
          entry_side: string
          id?: string
          ledger_transaction_id: string
        }
        Update: {
          account_id?: string
          amount?: number
          created_at?: string
          currency?: string
          entry_side?: string
          id?: string
          ledger_transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ledger_entries_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "ledger_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ledger_entries_ledger_transaction_id_fkey"
            columns: ["ledger_transaction_id"]
            isOneToOne: false
            referencedRelation: "ledger_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      ledger_transactions: {
        Row: {
          created_at: string
          id: string
          kind: string
          reference: string
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          reference: string
          status?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          reference?: string
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      partner_api_audit_log: {
        Row: {
          body_sha256: string | null
          created_at: string
          credential_id: string | null
          duration_ms: number
          error_code: string | null
          id: string
          method: string
          partner_id: string | null
          path: string
          request_id: string
          status_code: number
        }
        ComputedFields: never
        Insert: {
          body_sha256?: string | null
          created_at?: string
          credential_id?: string | null
          duration_ms: number
          error_code?: string | null
          id?: string
          method: string
          partner_id?: string | null
          path: string
          request_id: string
          status_code: number
        }
        Update: {
          body_sha256?: string | null
          created_at?: string
          credential_id?: string | null
          duration_ms?: number
          error_code?: string | null
          id?: string
          method?: string
          partner_id?: string | null
          path?: string
          request_id?: string
          status_code?: number
        }
        Relationships: [
          {
            foreignKeyName: "partner_api_audit_log_credential_id_fkey"
            columns: ["credential_id"]
            isOneToOne: false
            referencedRelation: "partner_credentials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_api_audit_log_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "integration_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_credentials: {
        Row: {
          created_at: string
          created_by: string | null
          environment: string
          expires_at: string | null
          id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          partner_id: string
          revoked_at: string | null
          scopes: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          environment?: string
          expires_at?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          partner_id: string
          revoked_at?: string | null
          scopes?: string[]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          environment?: string
          expires_at?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          partner_id?: string
          revoked_at?: string | null
          scopes?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "partner_credentials_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "integration_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_customer_links: {
        Row: {
          created_at: string
          external_customer_id: string
          id: string
          partner_id: string
          revoked_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_customer_id: string
          id?: string
          partner_id: string
          revoked_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          external_customer_id?: string
          id?: string
          partner_id?: string
          revoked_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_customer_links_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "integration_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_link_codes: {
        Row: {
          code_hash: string
          created_at: string
          expires_at: string
          id: string
          partner_id: string
          used_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          created_at?: string
          expires_at: string
          id?: string
          partner_id: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          expires_at?: string
          id?: string
          partner_id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_link_codes_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "integration_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_request_nonces: {
        Row: {
          created_at: string
          credential_id: string
          expires_at: string
          id: string
          nonce: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credential_id: string
          expires_at: string
          id?: string
          nonce: string
        }
        Update: {
          created_at?: string
          credential_id?: string
          expires_at?: string
          id?: string
          nonce?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_request_nonces_credential_id_fkey"
            columns: ["credential_id"]
            isOneToOne: false
            referencedRelation: "partner_credentials"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_transfer_requests: {
        Row: {
          amount: number
          created_at: string
          currency: string
          direction: string
          external_customer_id: string
          id: string
          idempotency_key: string
          partner_id: string
          reference: string
          status: string
          updated_at: string
          user_id: string
          wallet_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency: string
          direction: string
          external_customer_id: string
          id?: string
          idempotency_key: string
          partner_id: string
          reference: string
          status?: string
          updated_at?: string
          user_id: string
          wallet_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          direction?: string
          external_customer_id?: string
          id?: string
          idempotency_key?: string
          partner_id?: string
          reference?: string
          status?: string
          updated_at?: string
          user_id?: string
          wallet_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_transfer_requests_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "integration_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_transfer_requests_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_webhook_deliveries: {
        Row: {
          attempt_count: number
          created_at: string
          event_id: string
          event_type: string
          id: string
          last_error_code: string | null
          last_http_status: number | null
          next_attempt_at: string
          partner_id: string
          payload: NonNullable<Json>
          status: string
          subscription_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          created_at?: string
          event_id?: string
          event_type: string
          id?: string
          last_error_code?: string | null
          last_http_status?: number | null
          next_attempt_at?: string
          partner_id: string
          payload: NonNullable<Json>
          status?: string
          subscription_id: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          created_at?: string
          event_id?: string
          event_type?: string
          id?: string
          last_error_code?: string | null
          last_http_status?: number | null
          next_attempt_at?: string
          partner_id?: string
          payload?: NonNullable<Json>
          status?: string
          subscription_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_webhook_deliveries_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "integration_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partner_webhook_deliveries_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "partner_webhook_subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_webhook_subscriptions: {
        Row: {
          callback_url: string
          created_at: string
          created_by: string | null
          id: string
          partner_id: string
          secret_ciphertext: string
          secret_iv: string
          secret_version: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          callback_url: string
          created_at?: string
          created_by?: string | null
          id?: string
          partner_id: string
          secret_ciphertext: string
          secret_iv: string
          secret_version?: number
          status?: string
          updated_at?: string
        }
        Update: {
          callback_url?: string
          created_at?: string
          created_by?: string | null
          id?: string
          partner_id?: string
          secret_ciphertext?: string
          secret_iv?: string
          secret_version?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_webhook_subscriptions_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "integration_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          country: string
          created_at: string
          full_name: string
          phone: string
          preferred_currency: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          country?: string
          created_at?: string
          full_name?: string
          phone?: string
          preferred_currency?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          country?: string
          created_at?: string
          full_name?: string
          phone?: string
          preferred_currency?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          counterparty: string | null
          created_at: string
          destination_amount: number | null
          destination_currency: string | null
          id: string
          kind: string
          ledger_transaction_id: string | null
          reference: string
          source_amount: number
          source_currency: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          counterparty?: string | null
          created_at?: string
          destination_amount?: number | null
          destination_currency?: string | null
          id?: string
          kind: string
          ledger_transaction_id?: string | null
          reference: string
          source_amount: number
          source_currency: string
          status?: string
          user_id: string
        }
        Update: {
          counterparty?: string | null
          created_at?: string
          destination_amount?: number | null
          destination_currency?: string | null
          id?: string
          kind?: string
          ledger_transaction_id?: string | null
          reference?: string
          source_amount?: number
          source_currency?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_ledger_transaction_fk"
            columns: ["ledger_transaction_id"]
            isOneToOne: false
            referencedRelation: "ledger_transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      wallets: {
        Row: {
          balance: number
          created_at: string
          currency: string
          id: string
          pending_balance: number
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          created_at?: string
          currency: string
          id?: string
          pending_balance?: number
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          created_at?: string
          currency?: string
          id?: string
          pending_balance?: number
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_partner_request_nonce: {
        Args: { p_credential_id: string; p_expires_at: string; p_nonce: string }
        Returns: boolean
      }
      has_role: { Args: { _role: string; _user_id: string }; Returns: boolean }
      initialize_kitepay_account: {
        Args: {
          p_country?: string
          p_full_name?: string
          p_phone?: string
          p_preferred_currency?: string
          p_user_id: string
        }
        Returns: undefined
      }
      perform_wallet_action: {
        Args: {
          p_counterparty?: string
          p_destination_amount?: number
          p_destination_currency?: string
          p_kind: string
          p_source_amount: number
          p_source_currency: string
          p_user_id: string
        }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
