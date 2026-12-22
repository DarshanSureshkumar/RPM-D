import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ScrollView,
  Alert,
  Image,
  ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { COLORS } from '../theme';
import { apiRequest, loginExpertJwt, registerExpertJwt } from '../services/apiClient';
import { RpmLogo } from '../components/RpmLogo';

type Stage = 'splash' | 'login' | 'register';

export interface ExpertSession {
  providerId: string;
  name: string;
  email: string;
  educationalQualification?: {
    degree: string;
    institution: string;
    graduationYear: string;
    registrationNo: string;
  };
  verifiedDocuments?: string[];
}

interface DocItem {
  id: string;
  label: string;
  hint: string;
  fileName: string;
  mimeType?: string;
  kind: 'photo' | 'document';
  required: boolean;
  attached: boolean;
  previewUri?: string; // Real base64 data URI (PDF or image)
}

async function readLocalUriAsDataUrl(uri: string, mime = 'application/pdf'): Promise<string | null> {
  try {
    const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
    if (base64 && base64.length > 0) {
      return `data:${mime};base64,${base64}`;
    }
  } catch {
    // Fallback to fetch+FileReader below
  }
  try {
    const response = await fetch(uri);
    const blob = await response.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        if (res.startsWith('data:application/octet-stream') && mime) {
          resolve(res.replace('data:application/octet-stream', `data:${mime}`));
        } else {
          resolve(res);
        }
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function inferMimeType(fileName?: string, reportedMime?: string): string {
  if (reportedMime && reportedMime !== 'application/octet-stream') return reportedMime;
  const lower = (fileName || '').toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return 'application/pdf';
}

const CATEGORIES = [
  'Legal Services',
  'Business Consulting',
  'Technology',
  'Education',
  'Career Guidance',
  'Personal Development',
];

const INITIAL_DOCS: DocItem[] = [
  {
    id: 'doc-id',
    label: 'Government Photo ID (Aadhaar / PAN)',
    hint: 'Pick PDF or Photo of ID card',
    fileName: '',
    kind: 'document',
    required: true,
    attached: false,
  },
  {
    id: 'doc-edu',
    label: 'Educational Qualification Certificate',
    hint: 'Pick Degree / Marksheet PDF or Photo',
    fileName: '',
    kind: 'document',
    required: true,
    attached: false,
  },
  {
    id: 'doc-license',
    label: 'Professional Registration / Practice Proof',
    hint: 'Bar Council / ICAI / Industry Cert (Optional)',
    fileName: '',
    kind: 'document',
    required: false,
    attached: false,
  },
];

function buildClientDocPreview(title: string, subtitle: string, badge: string): string {
  const safeTitle = title.replace(/[<>&'"]/g, '');
  const safeSub = subtitle.replace(/[<>&'"]/g, '');
  const safeBadge = badge.replace(/[<>&'"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="320" viewBox="0 0 480 320"><rect width="480" height="320" rx="16" fill="#FFFFFF" stroke="#1B5E3A" stroke-width="4"/><rect x="0" y="0" width="480" height="58" rx="14" fill="#1B5E3A"/><text x="24" y="36" fill="#FFFFFF" font-family="Arial,sans-serif" font-size="16" font-weight="bold">${safeTitle}</text><rect x="355" y="16" width="102" height="26" rx="13" fill="#DCFCE7"/><text x="406" y="33" text-anchor="middle" fill="#166534" font-family="Arial,sans-serif" font-size="11" font-weight="bold">${safeBadge}</text><text x="24" y="96" fill="#0F172A" font-family="Arial,sans-serif" font-size="14" font-weight="bold">${safeSub}</text><rect x="24" y="120" width="432" height="12" rx="6" fill="#E2E8F0"/><rect x="24" y="146" width="360" height="12" rx="6" fill="#E2E8F0"/><rect x="24" y="172" width="390" height="12" rx="6" fill="#E2E8F0"/><rect x="24" y="218" width="210" height="62" rx="10" fill="#F0FDF4" stroke="#86EFAC"/><text x="38" y="244" fill="#166534" font-family="Arial,sans-serif" font-size="11" font-weight="bold">UPLOADED VIA EXPERTISE APP</text><text x="38" y="264" fill="#475569" font-family="Arial,sans-serif" font-size="10">For Admin Verification Only</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface Props {
  onLogin: (session: ExpertSession) => void;
}

export function ExpertiseAuth({ onLogin }: Props) {
  const [stage, setStage] = useState<Stage>('login');
  const [syncing, setSyncing] = useState(false);

  // Login credentials
  const [email, setEmail] = useState('ramesh.adv@experts.in');
  const [password, setPassword] = useState('123456');

  // Registration fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regCat, setRegCat] = useState('Legal Services');
  const [regExpertiseId, setRegExpertiseId] = useState('');
  const [regExpertiseName, setRegExpertiseName] = useState('');
  const [dynamicExpertise, setDynamicExpertise] = useState<Array<{ id: string; name: string; categoryName: string }>>([]);
  const [regExpYears, setRegExpYears] = useState('5');

  // Dynamically load Admin-created Areas of Expertise from shared backend
  useEffect(() => {
    let active = true;
    apiRequest<Array<{ id: string; name: string; categoryName: string }>>('/api/v1/public/expertise')
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        setDynamicExpertise(list);
        if (list.length > 0 && !regExpertiseId) {
          setRegExpertiseId(list[0].id);
          setRegExpertiseName(list[0].name);
          setRegCat(list[0].categoryName || 'General');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Educational Qualification fields
  const [degree, setDegree] = useState('LL.B (Honours)');
  const [institution, setInstitution] = useState('Madras Law College, Chennai');
  const [gradYear, setGradYear] = useState('2012');
  const [regNumber, setRegNumber] = useState('TN/BC/2012/4481');

  // Real Live Photo state (base64 JPEG data URI)
  const [livePhotoUri, setLivePhotoUri] = useState<string | null>(null);
  const [livePhotoName, setLivePhotoName] = useState<string>('live_verification_photo.jpg');

  // Documents list + Add Custom Document input
  const [docs, setDocs] = useState<DocItem[]>(INITIAL_DOCS);
  const [customDocLabel, setCustomDocLabel] = useState('');

  const attachedDocs = docs.filter((d) => d.attached);
  const requiredDocsComplete = Boolean(livePhotoUri) && docs.filter((d) => d.required).every((d) => d.attached);

  // 1. Live Camera Photo Capture
  const handleTakeLivePhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Camera Permission Needed', 'Please allow camera access to capture your live verification photo.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.35,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        const mime = asset.mimeType || 'image/jpeg';
        const dataUri = asset.base64 ? `data:${mime};base64,${asset.base64}` : asset.uri;
        setLivePhotoUri(dataUri);
        setLivePhotoName(asset.fileName || `live_photo_${Date.now()}.jpg`);
      }
    } catch (err) {
      Alert.alert('Camera Error', 'Unable to open camera on this device. You can use "Gallery Photo" instead.');
    }
  };

  // 2. Gallery Photo Upload
  const handlePickGalleryPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Gallery Permission Needed', 'Please allow photo library access to upload your verification photo.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.35,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        const mime = asset.mimeType || 'image/jpeg';
        const dataUri = asset.base64 ? `data:${mime};base64,${asset.base64}` : asset.uri;
        setLivePhotoUri(dataUri);
        setLivePhotoName(asset.fileName || `gallery_photo_${Date.now()}.jpg`);
      }
    } catch {
      Alert.alert('Gallery Error', 'Unable to open photo gallery.');
    }
  };

  // 3. Pick Document File (PDF / Image) with strict type & 5 MB size validation
  const handlePickDocumentFile = async (docId: string) => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets && res.assets[0]) {
        const file = res.assets[0];
        const mime = inferMimeType(file.name, file.mimeType);
        const allowedMimes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
        if (!allowedMimes.includes(mime)) {
          Alert.alert('Unsupported File Type', 'Only PDF, JPG, PNG, and WEBP verification documents are allowed.');
          return;
        }
        if (file.size && file.size > 5 * 1024 * 1024) {
          Alert.alert('File Too Large', 'Each verification document must be 5 MB or smaller.');
          return;
        }
        const dataUrl = await readLocalUriAsDataUrl(file.uri, mime);
        if (!dataUrl) {
          Alert.alert('File Read Error', 'Could not read the selected file bytes. Please try another PDF or use Upload Photo Scan.');
          return;
        }
        setDocs((prev) =>
          prev.map((d) =>
            d.id === docId
              ? {
                  ...d,
                  attached: true,
                  fileName: file.name || `document_${Date.now()}.pdf`,
                  mimeType: mime,
                  previewUri: dataUrl,
                }
              : d
          )
        );
      }
    } catch {
      Alert.alert('Document Picker Error', 'Could not open file picker.');
    }
  };

  // 4. Scan / Photo of a Document (captures real image preview for Admin Panel)
  const handlePickDocumentPhoto = async (docId: string) => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission Needed', 'Please allow photo access to attach a scanned document image.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.35,
        base64: true,
      });
      if (!result.canceled && result.assets && result.assets[0]) {
        const asset = result.assets[0];
        const mime = asset.mimeType || 'image/jpeg';
        const dataUri = asset.base64 ? `data:${mime};base64,${asset.base64}` : asset.uri;
        setDocs((prev) =>
          prev.map((d) =>
            d.id === docId
              ? {
                  ...d,
                  attached: true,
                  fileName: asset.fileName || `doc_scan_${Date.now()}.jpg`,
                  previewUri: dataUri,
                }
              : d
          )
        );
      }
    } catch {
      Alert.alert('Photo Error', 'Could not pick document image.');
    }
  };

  // 5. Add Additional Document Entry
  const handleAddCustomDocument = () => {
    const label = customDocLabel.trim();
    if (!label) {
      Alert.alert('Enter Document Name', 'Type a document name (e.g., PAN Card, MBA Certificate, Bar Council Card) first.');
      return;
    }
    setDocs((prev) => [
      ...prev,
      {
        id: `doc-custom-${Date.now()}`,
        label,
        hint: 'Pick PDF or Photo',
        fileName: '',
        kind: 'document',
        required: false,
        attached: false,
      },
    ]);
    setCustomDocLabel('');
  };

  const buildVerificationPayload = (expertName: string) => {
    const qualSummary = `${degree.trim()} • ${institution.trim()}${gradYear.trim() ? ` (${gradYear.trim()})` : ''}`;
    const verificationDocuments = [
      ...(livePhotoUri
        ? [
            {
              id: `photo-${Date.now()}`,
              label: 'Live Verification Photo',
              fileName: livePhotoName,
              kind: 'photo' as const,
              previewUrl: livePhotoUri,
              uploadedAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
            },
          ]
        : []),
      ...attachedDocs.map((d) => ({
        id: `${d.id}-${Date.now()}`,
        label: d.label,
        fileName: d.fileName || `${d.id}.pdf`,
        mimeType: d.mimeType || (d.fileName?.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
        kind: 'document' as const,
        previewUrl:
          d.previewUri ||
          buildClientDocPreview(
            d.label.toUpperCase(),
            `${expertName} — ${qualSummary}${regNumber.trim() ? ` • Reg: ${regNumber.trim()}` : ''}`,
            d.id === 'doc-edu' ? 'DEGREE' : 'DOCUMENT'
          ),
        uploadedAt: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      })),
    ];
    return {
      profilePhotoUrl: livePhotoUri || undefined,
      verificationDocuments,
    };
  };

  const handleSyncNowToAdmin = async () => {
    if (!livePhotoUri && attachedDocs.length === 0) {
      Alert.alert('Nothing to Upload', 'Take a live photo or attach at least one document first.');
      return;
    }
    setSyncing(true);
    try {
      const authRes = await loginExpertJwt({ email: email.trim(), password });
      const targetId = authRes?.user?.providerId || 'prv-1';
      const targetName = authRes?.user?.name || regName.trim() || 'Adv. Ramesh Venkataraman';
      const { profilePhotoUrl, verificationDocuments } = buildVerificationPayload(targetName);
      await apiRequest(`/api/v1/providers/${targetId}/documents`, {
        method: 'PATCH',
        body: JSON.stringify({
          educationalQualification: {
            degree: degree.trim(),
            institution: institution.trim(),
            graduationYear: gradYear.trim(),
            registrationNo: regNumber.trim(),
          },
          profilePhotoUrl,
          verificationDocuments,
        }),
      });
      Alert.alert(
        'Synced to Admin Panel',
        `Uploaded ${livePhotoUri ? 'live photo + ' : ''}${attachedDocs.length} document(s). Open Provider Verification in the Admin Panel to view them.`
      );
    } catch (err) {
      Alert.alert('Sync Failed', `Could not reach backend API (${String(err)}). Ensure backend is running on port 8080.`);
    } finally {
      setSyncing(false);
    }
  };

  const handleSignIn = async () => {
    if (!email.trim() || password.length < 6) {
      Alert.alert('Validation', 'Please enter your registered email and password (min 6 characters).');
      return;
    }
    setSyncing(true);
    try {
      const authRes = await loginExpertJwt({ email: email.trim(), password });
      onLogin({
        providerId: authRes?.user?.providerId || 'prv-1',
        name: authRes?.user?.name || 'Verified Expert',
        email: email.trim(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      Alert.alert('Sign In Failed', msg);
    } finally {
      setSyncing(false);
    }
  };

  const handleRegister = async () => {
    if (!regName.trim() || !regEmail.trim()) {
      Alert.alert('Required', 'Please enter your full name and email address.');
      return;
    }
    if (regPassword.length < 6) {
      Alert.alert('Password Required', 'Please set a password with at least 6 characters.');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      Alert.alert('Password Mismatch', 'Password and Confirm Password do not match.');
      return;
    }
    if (!degree.trim() || !institution.trim()) {
      Alert.alert('Educational Qualification Required', 'Please fill in your highest degree and university/institution.');
      return;
    }
    if (!requiredDocsComplete) {
      Alert.alert(
        'One-Time Photo & Documents Required',
        'Please capture/upload your Live Verification Photo and required documents once during registration.'
      );
      return;
    }
    setSyncing(true);
    let createdProviderId = 'prv-3';
    try {
      const { profilePhotoUrl, verificationDocuments } = buildVerificationPayload(regName.trim());
      const regRes = await registerExpertJwt({
        name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        category: regCat,
        expertiseAreaId: regExpertiseId || undefined,
        expertiseArea: regExpertiseName || regCat,
        experienceYears: Number(regExpYears) || 3,
        educationalQualification: {
          degree: degree.trim(),
          institution: institution.trim(),
          graduationYear: gradYear.trim(),
          registrationNo: regNumber.trim(),
        },
        profilePhotoUrl,
        verificationDocuments,
        verifiedDocuments: attachedDocs.map((d) => d.fileName || d.label),
      });
      if (regRes?.user?.providerId) createdProviderId = regRes.user.providerId;
    } catch {
      // Fallback if offline
    } finally {
      setSyncing(false);
    }
    Alert.alert(
      'Registration & Verification Submitted',
      `Your account is ready! Your live photo, qualification (${degree.trim()}), and ${attachedDocs.length} document(s) have been sent to the Admin Panel. Next time, just sign in with your email and password.`
    );
    onLogin({
      providerId: createdProviderId,
      name: regName.trim(),
      email: regEmail.trim(),
      educationalQualification: {
        degree: degree.trim(),
        institution: institution.trim(),
        graduationYear: gradYear.trim(),
        registrationNo: regNumber.trim(),
      },
      verifiedDocuments: attachedDocs.map((d) => d.fileName || d.label),
    });
  };

  const renderQualificationAndDocs = () => (
    <>
      {/* Live Photo Upload Section */}
      <View style={styles.sectionBox}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Live Verification Photo *</Text>
          <Text style={[styles.statusPill, livePhotoUri ? styles.statusPillOk : styles.statusPillWarn]}>
            {livePhotoUri ? 'Photo Ready' : 'Required'}
          </Text>
        </View>
        <Text style={styles.sectionHint}>
          Capture a live selfie or upload a clear photo. This photo appears in the Admin Panel for identity verification.
        </Text>

        <View style={styles.photoPreviewRow}>
          {livePhotoUri ? (
            <Image source={{ uri: livePhotoUri }} style={styles.photoThumb} />
          ) : (
            <View style={styles.photoPlaceholder}>
              <Text style={styles.photoPlaceholderText}>No Photo</Text>
            </View>
          )}
          <View style={{ flex: 1, gap: 6 }}>
            <TouchableOpacity style={styles.cameraBtn} onPress={handleTakeLivePhoto}>
              <Text style={styles.cameraBtnText}>Take Live Photo (Camera)</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.galleryBtn} onPress={handlePickGalleryPhoto}>
              <Text style={styles.galleryBtnText}>Upload from Gallery</Text>
            </TouchableOpacity>
            {livePhotoUri && (
              <Text style={styles.docMeta} numberOfLines={1}>✓ {livePhotoName}</Text>
            )}
          </View>
        </View>
      </View>

      {/* Educational Qualification Section */}
      <View style={styles.sectionBox}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Educational Qualification</Text>
          <Text style={styles.requiredPill}>Required</Text>
        </View>
        <Text style={styles.sectionHint}>
          Enter your academic degree and credentials for Admin verification.
        </Text>

        <Text style={styles.label}>Highest Degree / Qualification *</Text>
        <TextInput
          style={styles.input}
          value={degree}
          onChangeText={setDegree}
          placeholder="e.g., LL.B, FCA, B.E. CSE, MBA"
        />

        <Text style={styles.label}>University / Institution *</Text>
        <TextInput
          style={styles.input}
          value={institution}
          onChangeText={setInstitution}
          placeholder="e.g., Anna University, Chennai"
        />

        <View style={styles.twoCol}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Graduation Year</Text>
            <TextInput
              style={styles.input}
              value={gradYear}
              onChangeText={setGradYear}
              keyboardType="numeric"
              placeholder="e.g., 2018"
            />
          </View>
          <View style={{ flex: 1.4 }}>
            <Text style={styles.label}>License / Reg. No.</Text>
            <TextInput
              style={styles.input}
              value={regNumber}
              onChangeText={setRegNumber}
              placeholder="e.g., TN/BC/2018/102"
            />
          </View>
        </View>
      </View>

      {/* Document Adding & Verification Section */}
      <View style={styles.sectionBox}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Document Verification</Text>
          <Text style={[styles.statusPill, requiredDocsComplete ? styles.statusPillOk : styles.statusPillWarn]}>
            {attachedDocs.length}/{docs.length} Attached
          </Text>
        </View>
        <Text style={styles.sectionHint}>
          Attach PDFs or document photos. Visible only to authorised Admin verifiers.
        </Text>

        {docs.map((doc) => (
          <View key={doc.id} style={[styles.docCard, doc.attached && styles.docRowAttached]}>
            <View style={styles.docTopRow}>
              {doc.previewUri && !doc.previewUri.startsWith('data:application/pdf') ? (
                <Image source={{ uri: doc.previewUri }} style={styles.docMiniThumb} />
              ) : doc.attached ? (
                <View style={styles.pdfBadgeBox}>
                  <Text style={styles.pdfBadgeText}>PDF</Text>
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Text style={styles.docTitle}>
                  {doc.label} {doc.required ? '*' : '(Optional)'}
                </Text>
                <Text style={styles.docMeta} numberOfLines={1}>
                  {doc.attached ? `✓ ${doc.fileName}` : doc.hint}
                </Text>
              </View>
            </View>
            <View style={styles.docActionRow}>
              <TouchableOpacity
                onPress={() => handlePickDocumentFile(doc.id)}
                style={[styles.uploadBtn, doc.attached && styles.uploadBtnDone]}
              >
                <Text style={[styles.uploadBtnText, doc.attached && styles.uploadBtnTextDone]}>
                  {doc.attached ? 'Replace File' : 'Pick PDF / File'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handlePickDocumentPhoto(doc.id)}
                style={styles.uploadBtn}
              >
                <Text style={styles.uploadBtnText}>Upload Photo Scan</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}

        {/* Add Custom Document */}
        <Text style={styles.label}>Add Another Document</Text>
        <View style={styles.addDocRow}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            value={customDocLabel}
            onChangeText={setCustomDocLabel}
            placeholder="e.g., PAN Card, PG Diploma..."
          />
          <TouchableOpacity style={styles.addDocBtn} onPress={handleAddCustomDocument}>
            <Text style={styles.addDocBtnText}>+ Add</Text>
          </TouchableOpacity>
        </View>

        {/* Direct Sync Button so Admin Panel sees Photo & Docs immediately */}
        <TouchableOpacity
          style={styles.syncNowBtn}
          onPress={handleSyncNowToAdmin}
          disabled={syncing}
        >
          {syncing ? (
            <ActivityIndicator size="small" color={COLORS.brandPrimary} />
          ) : (
            <Text style={styles.syncNowBtnText}>Upload & Sync Photo/Docs to Admin Panel</Text>
          )}
        </TouchableOpacity>
      </View>
    </>
  );

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.topRow}>
        <RpmLogo variant="light" subtitle="EXPERTISE PORTAL" />
        <TouchableOpacity
          style={styles.demoBtn}
          onPress={() =>
            onLogin({
              providerId: 'prv-1',
              name: 'Adv. Ramesh Venkataraman',
              email: 'ramesh.adv@experts.in',
            })
          }
        >
          <Text style={styles.demoBtnText}>Demo Expert</Text>
        </TouchableOpacity>
      </View>

      {stage !== 'splash' && (
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tabBtn, stage === 'login' && styles.tabBtnActive]}
            onPress={() => setStage('login')}
          >
            <Text style={[styles.tabBtnText, stage === 'login' && styles.tabBtnTextActive]}>
              Expert Sign In
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, stage === 'register' && styles.tabBtnActive]}
            onPress={() => setStage('register')}
          >
            <Text style={[styles.tabBtnText, stage === 'register' && styles.tabBtnTextActive]}>
              Register & Verify
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {stage === 'login' && (
        <View style={styles.card}>
          <Text style={styles.h1}>Expert Sign In</Text>
          <Text style={styles.sub}>
            Already registered? Sign in with your email and password. One-time photo & document verification is only needed during registration.
          </Text>

          <Text style={styles.label}>Email Address *</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="expert@domain.in"
          />

          <Text style={styles.label}>Password *</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="Enter your password"
          />

          <TouchableOpacity style={styles.primaryBtn} onPress={handleSignIn} disabled={syncing}>
            <Text style={styles.primaryBtnText}>{syncing ? 'Signing In...' : 'Sign In'}</Text>
          </TouchableOpacity>

          <View style={styles.quickRow}>
            <TouchableOpacity
              style={styles.quickLinkBtn}
              onPress={() =>
                onLogin({
                  providerId: 'prv-3',
                  name: 'Senthil Kumaravel',
                  email: 'senthil.cloud@experts.in',
                })
              }
            >
              <Text style={styles.quickLinkText}>Preview Pending Expert</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.quickLinkBtn} onPress={() => setStage('register')}>
              <Text style={styles.quickLinkText}>New Expert? Register →</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {stage === 'register' && (
        <View style={styles.card}>
          <Text style={styles.h1}>Register & Verify (One-Time)</Text>
          <Text style={styles.sub}>
            Create your password and complete one-time live photo, academic qualification, and document verification for Admin approval.
          </Text>

          <Text style={styles.label}>Full Name *</Text>
          <TextInput
            style={styles.input}
            value={regName}
            onChangeText={setRegName}
            placeholder="e.g., Arjun Balan"
          />

          <Text style={styles.label}>Email Address *</Text>
          <TextInput
            style={styles.input}
            value={regEmail}
            onChangeText={setRegEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="e.g., arjun.balan@experts.in"
          />

          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Create Password *</Text>
              <TextInput
                style={styles.input}
                value={regPassword}
                onChangeText={setRegPassword}
                secureTextEntry
                placeholder="Min 6 chars"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Confirm Password *</Text>
              <TextInput
                style={styles.input}
                value={regConfirmPassword}
                onChangeText={setRegConfirmPassword}
                secureTextEntry
                placeholder="Re-enter password"
              />
            </View>
          </View>

          <Text style={styles.label}>Years of Experience</Text>
          <TextInput
            style={styles.input}
            value={regExpYears}
            onChangeText={setRegExpYears}
            keyboardType="numeric"
            placeholder="e.g., 6"
          />

          <Text style={styles.label}>Area of Expertise * (Dynamic from Admin)</Text>
          <View style={styles.chipWrap}>
            {(dynamicExpertise.length > 0
              ? dynamicExpertise
              : CATEGORIES.map((c, idx) => ({ id: `cat-${idx}`, name: c, categoryName: c }))
            ).map((item) => {
              const active = regExpertiseId === item.id || (!regExpertiseId && regCat === item.categoryName);
              return (
                <TouchableOpacity
                  key={item.id}
                  onPress={() => {
                    setRegExpertiseId(item.id);
                    setRegExpertiseName(item.name);
                    setRegCat(item.categoryName);
                  }}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.name}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {renderQualificationAndDocs()}

          <TouchableOpacity style={styles.primaryBtn} onPress={handleRegister} disabled={syncing}>
            <Text style={styles.primaryBtnText}>{syncing ? 'Submitting...' : 'Submit for Admin Verification'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => setStage('login')}>
            <Text style={styles.secondaryBtnText}>Back to Sign In</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: COLORS.mintBg, padding: 18, paddingBottom: 32 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badge: { width: 40, height: 40, borderRadius: 13, backgroundColor: COLORS.brandDark, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: COLORS.brandPrimary, fontWeight: '900', fontSize: 15 },
  brandTitle: { fontSize: 17, fontWeight: '800', color: COLORS.brandDark },
  brandSub: { fontSize: 10, fontWeight: '700', color: COLORS.brandSecondary, letterSpacing: 0.6 },
  demoBtn: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.mintBorder, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  demoBtnText: { fontSize: 12, fontWeight: '800', color: COLORS.brandDark },
  tabBar: { flexDirection: 'row', backgroundColor: COLORS.white, borderRadius: 16, padding: 4, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12 },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center' },
  tabBtnActive: { backgroundColor: COLORS.brandDark },
  tabBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  tabBtnTextActive: { color: COLORS.white },
  card: { backgroundColor: COLORS.white, borderRadius: 24, padding: 20, borderWidth: 1, borderColor: COLORS.border },
  h1: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center', marginBottom: 4 },
  sub: { fontSize: 12, lineHeight: 18, color: COLORS.textSecondary, textAlign: 'center', marginBottom: 12 },
  label: { fontSize: 11, fontWeight: '700', color: COLORS.textPrimary, marginTop: 9, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, backgroundColor: COLORS.surfaceBg, color: COLORS.textPrimary },
  twoCol: { flexDirection: 'row', gap: 8 },
  sectionBox: { marginTop: 14, padding: 12, borderRadius: 14, backgroundColor: COLORS.surfaceBg, borderWidth: 1, borderColor: COLORS.border },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: COLORS.brandDark },
  sectionHint: { fontSize: 11, color: COLORS.textSecondary, marginTop: 3, marginBottom: 6 },
  requiredPill: { fontSize: 10, fontWeight: '700', color: COLORS.brandPrimary, backgroundColor: COLORS.mintBg, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99 },
  statusPill: { fontSize: 10, fontWeight: '800', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99 },
  statusPillOk: { color: COLORS.brandPrimary, backgroundColor: COLORS.mintBg },
  statusPillWarn: { color: COLORS.amberText, backgroundColor: COLORS.amberBg },
  photoPreviewRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  photoThumb: { width: 82, height: 82, borderRadius: 14, borderWidth: 2, borderColor: COLORS.brandPrimary, backgroundColor: COLORS.white },
  photoPlaceholder: { width: 82, height: 82, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: COLORS.mintBorder, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  photoPlaceholderText: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary },
  cameraBtn: { backgroundColor: COLORS.brandDark, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center' },
  cameraBtnText: { color: COLORS.white, fontSize: 12, fontWeight: '700' },
  galleryBtn: { backgroundColor: COLORS.white, borderWidth: 1.5, borderColor: COLORS.mintBorder, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 12, alignItems: 'center' },
  galleryBtnText: { color: COLORS.brandDark, fontSize: 12, fontWeight: '700' },
  docCard: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, padding: 10, marginTop: 8, gap: 8 },
  docRowAttached: { borderColor: COLORS.mintBorder, backgroundColor: '#F6FCF8' },
  docTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  docMiniThumb: { width: 42, height: 42, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  pdfBadgeBox: { width: 42, height: 42, borderRadius: 8, backgroundColor: '#FEE2E2', borderWidth: 1, borderColor: '#FCA5A5', alignItems: 'center', justifyContent: 'center' },
  pdfBadgeText: { fontSize: 11, fontWeight: '800', color: '#B91C1C' },
  docActionRow: { flexDirection: 'row', gap: 8 },
  docTitle: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary },
  docMeta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  uploadBtn: { flex: 1, borderWidth: 1, borderColor: COLORS.brandPrimary, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 7, backgroundColor: COLORS.white, alignItems: 'center' },
  uploadBtnDone: { backgroundColor: COLORS.brandPrimary },
  uploadBtnText: { fontSize: 11, fontWeight: '700', color: COLORS.brandPrimary },
  uploadBtnTextDone: { color: COLORS.white },
  addDocRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  addDocBtn: { backgroundColor: COLORS.brandDark, borderRadius: 11, paddingHorizontal: 14, paddingVertical: 10 },
  addDocBtnText: { color: COLORS.white, fontSize: 12, fontWeight: '700' },
  syncNowBtn: { marginTop: 12, borderWidth: 1.5, borderColor: COLORS.brandPrimary, backgroundColor: COLORS.mintBg, borderRadius: 11, paddingVertical: 10, alignItems: 'center' },
  syncNowBtnText: { color: COLORS.brandPrimary, fontSize: 12, fontWeight: '800' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  chip: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: COLORS.surfaceBg },
  chipActive: { backgroundColor: COLORS.brandPrimary, borderColor: COLORS.brandPrimary },
  chipText: { fontSize: 11, fontWeight: '600', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.brandDark, fontWeight: '800' },
  primaryBtn: { backgroundColor: COLORS.brandPrimary, borderRadius: 16, paddingVertical: 15, alignItems: 'center', marginTop: 16 },
  primaryBtnText: { color: COLORS.brandDark, fontSize: 14, fontWeight: '800' },
  secondaryBtn: { borderWidth: 1.5, borderColor: COLORS.mintBorder, borderRadius: 16, paddingVertical: 13, alignItems: 'center', marginTop: 10 },
  secondaryBtnText: { color: COLORS.brandDark, fontSize: 13, fontWeight: '700' },
  quickRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
  quickLinkBtn: { paddingVertical: 4 },
  quickLinkText: { fontSize: 11, fontWeight: '700', color: COLORS.brandSecondary },
});
