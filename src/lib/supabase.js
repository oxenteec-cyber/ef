import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://rmkbciotzdhzemihujjh.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJta2JjaW90emRoemVtaWh1ampoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY1Mjg4MDIsImV4cCI6MjA5MjEwNDgwMn0.RgRVlthCXFEPW6BrDBPmDUkfvkw3dpo4H1x69NraNZg'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)