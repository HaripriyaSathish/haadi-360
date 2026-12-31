<?php
declare(strict_types=1);

function check(array $rules): void
{
    $errors = array_filter($rules);
    if ($errors) throw new ApiError(422, form_text('check'), $errors);
}

function handle_enquiry(): never
{
    $b = body();
    $done = ['ok' => true];
    if (clean($b['website'] ?? '') !== '') json_out($done, 201); // hidden field filled in: a bot
    $v = [];
    foreach (['name', 'organization', 'email', 'mobile', 'service', 'subject', 'message'] as $k) $v[$k] = clean($b[$k] ?? '');
    $v['mobile'] = mobile_clean($v['mobile']);
    $form = json_decode(q("SELECT s.content FROM sections s JOIN pages p ON p.id = s.page_id WHERE p.slug = 'contact' AND s.section_key = 'enquiry' AND s.is_visible = 1")->fetchColumn() ?: '{}', true);
    check([
        'name' => rule_name($v['name']), 'organization' => rule_organization($v['organization']), 'email' => rule_email($v['email']), 'mobile' => rule_mobile($v['mobile']),
        'service' => rule_choice($v['service'], $form['service_options'] ?? [], ($form['service_error'] ?? '') ?: form_text('choice_wrong')), 'subject' => ($v['subject'] === '' ? ($form['subject_error'] ?? '') ?: form_text('check') : rule_words($v['subject'], 'a subject', 3, 150, true)), 'message' => ($v['message'] === '' ? ($form['message_error'] ?? '') ?: form_text('check') : rule_words($v['message'], 'your message', 10, 2000, true)),
    ]);
    too_many('enquiry', 10, 60, form_text('limit'));
    hit('enquiry');
    $id = insert_id('INSERT INTO enquiries (name, organization, email, mobile, service, subject, message) VALUES (?,?,?,?,?,?,?)', [$v['name'], $v['organization'] ?: null, $v['email'], $v['mobile'], $v['service'], $v['subject'], $v['message']]);
    notify('enquiries', $id, 'New enquiry: ' . $v['subject'], ['Name' => $v['name'], 'Organization' => $v['organization'], 'Email' => $v['email'], 'Mobile' => $v['mobile'], 'Service' => $v['service'], 'Subject' => $v['subject'], 'Message' => $v['message']], $v['email']);
    json_out($done, 201);
}

/** Checks a resume by its real content. Returns the safe extension or throws. */
function resume_extension(array $file): string
{
    $fail = fn(string $m) => throw new ApiError(422, form_text('check'), ['resume' => $m]);
    if (in_array($file['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) || $file['size'] > 5 * 1024 * 1024) $fail(form_text('file_big'));
    if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) $fail(form_text('file_failed'));
    $ext = strtolower(pathinfo((string) $file['name'], PATHINFO_EXTENSION));
    $data = file_get_contents($file['tmp_name']);
    $real = match (true) {
        str_starts_with($data, '%PDF-') => 'pdf',
        str_starts_with($data, "PK\x03\x04") && str_contains($data, 'word/') => 'docx',
        str_starts_with($data, "\xD0\xCF\x11\xE0") => 'doc',
        default => '',
    };
    if ($real === '' || $real !== $ext) $fail(form_text('file_type'));
    return $real;
}

function handle_application(): never
{
    if (!$_POST && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) throw new ApiError(422, form_text('check'), ['resume' => form_text('file_big')]);
    if (clean($_POST['website'] ?? '') !== '') json_out(['ok' => true], 201);
    $v = [];
    foreach (['name', 'email', 'mobile', 'location', 'area', 'employment_type', 'qualification', 'experience', 'message'] as $k) $v[$k] = clean($_POST[$k] ?? '');
    $v['mobile'] = mobile_clean($v['mobile']);
    $form = json_decode(q("SELECT s.content FROM sections s JOIN pages p ON p.id = s.page_id WHERE p.slug = 'careers' AND s.section_key = 'interest' AND s.is_visible = 1")->fetchColumn() ?: '{}', true);
    check([
        'name' => rule_name($v['name']), 'email' => rule_email($v['email']), 'mobile' => rule_mobile($v['mobile']), 'location' => rule_letters($v['location'], 'location'),
        'area' => rule_choice($v['area'], $form['area_options'] ?? [], ($form['area_error'] ?? '') ?: form_text('choice_wrong')), 'employment_type' => rule_choice($v['employment_type'], $form['employment_options'] ?? [], form_text('choice_wrong'), false),
        'qualification' => rule_words($v['qualification'], 'your qualification', 2, 120, false), 'experience' => rule_experience($v['experience']), 'message' => rule_words($v['message'], 'additional information', 5, 2000, false),
    ]);
    $file = $_FILES['resume'] ?? null;
    $ext = $file && $file['error'] !== UPLOAD_ERR_NO_FILE ? resume_extension($file) : null;
    too_many('application', 10, 60, form_text('limit'));
    hit('application');
    $stored = $name = null;
    if ($ext) {
        $stored = bin2hex(random_bytes(16)) . ".$ext";
        $name = mb_substr(preg_replace('/[^\p{L}\p{N} ._-]/u', '', mb_scrub(basename((string) $file['name']))) ?: "resume.$ext", -190);
        if (!move_uploaded_file($file['tmp_name'], ROOT . "/storage/resumes/$stored")) throw new RuntimeException('Resume could not be stored.');
        keep_file("/storage/resumes/$stored");
    }
    $id = insert_id('INSERT INTO applications (name, email, mobile, location, area, employment_type, qualification, experience, resume_file, resume_name, message) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        [$v['name'], $v['email'], $v['mobile'], $v['location'] ?: null, $v['area'], $v['employment_type'] ?: null, $v['qualification'] ?: null, $v['experience'] === '' ? null : $v['experience'], $stored, $name, $v['message'] ?: null]);
    notify('applications', $id, 'New interest form: ' . $v['name'], ['Name' => $v['name'], 'Email' => $v['email'], 'Mobile' => $v['mobile'], 'Location' => $v['location'], 'Area of interest' => $v['area'], 'Employment type' => $v['employment_type'], 'Qualification' => $v['qualification'], 'Experience (years)' => $v['experience'], 'Resume' => $name ? "$name (open it in the admin panel)" : 'Not attached', 'Additional information' => $v['message']], $v['email']);
    json_out(['ok' => true], 201);
}
