"""Hand-written training examples for fields Greenhouse forms rarely contain
(addresses, date of birth, dial codes…) plus tricky look-alikes that must NOT
be filled. Used for training only, never for validation or test.
"""
SEEDS = {
    "firstName": "First name|Given name|Forename|First name (as on passport)|Legal given name|fname|Candidate first name",
    "middleName": "Middle name|Middle initial|Middle name (optional)|Second name / middle name|Middle name(s)",
    "lastName": "Last name|Surname|Family name|Last name / surname|lname|Candidate last name|Legal surname",
    "fullName": "Name|Full name|Your name|Your full name|Candidate name|Applicant name|Name as per Aadhaar card|Full legal name|Name and surname",
    "preferredName": "Preferred name|Nickname|What should we call you?|Known as|Goes by|Name you like to be called|Preferred first name (if different)",
    "email": "Email|E-mail|Email address|Your email|Personal email address|Email ID|Confirm email|Contact email|Primary email|Where can we email you?|Re-enter your email address",
    "phone": "Phone|Phone number|Mobile|Mobile number|Contact number|Telephone|Cell phone|WhatsApp number|Primary phone|Your phone number|Best number to reach you on|Contact no.|Mobile no",
    "phoneCountryCode": "Country code|Phone country code|Dial code|Country dialing code|Country calling code|Country phone code|ISD code",
    "dateOfBirth": "Date of birth|DOB|Birth date|Birthday|Date of birth (DD/MM/YYYY)|When were you born?|Your date of birth",
    "street": "Address|Street address|Address line 1|Home address|Residential address|Current address|Permanent address|Mailing address|Street and number|Postal address|House number and street|What is your home address?",
    "street2": "Address line 2|Apartment, suite, etc.|Apt / Unit|Address 2|Unit number|Apartment number|Flat / suite (optional)",
    "city": "City|Town|City / Town|Current city|Home city|Town or city|City of residence|Which city do you live in?|What city are you in?",
    "state": "State|State / Province|Province|Region|State of residence|County / State|Which state are you in?",
    "postalCode": "Zip|Zip code|Postal code|Postcode|PIN code|ZIP / Postal code|Pincode|Area pincode",
    "country": "Country|Country of residence|Country / Region|Current country|Which country do you live in?|Country you are based in|What country do you reside in?",
    "nationality": "Nationality|Citizenship|Country of citizenship|What is your nationality?|Citizen of|Which country are you a citizen of?|Of which countries are you a citizen?",
    "location": "Location|Current location|Location (city)|Where do you live?|Where are you based right now?|City and country|Your location|Where are you living at the moment?|Tell us where you are located|Present location|Which city and country are you in?",
    "linkedin": "LinkedIn|LinkedIn URL|LinkedIn profile|Link to your LinkedIn|LinkedIn profile URL|Your LinkedIn page",
    "github": "GitHub|GitHub URL|GitHub profile|GitHub username|Link to your GitHub|Git profile",
    "portfolio": "Portfolio|Portfolio URL|Website|Personal website|Personal site|Link to your portfolio|Blog|Other links|Your website|Online portfolio|Behance / Dribbble link|Link to your work samples",
    "twitter": "Twitter|X (Twitter)|Twitter handle|X handle|Twitter URL|X profile link",
    "currentTitle": "Current title|Job title|Current role|Current position|Designation|Current designation|What is your current role?|Present job title|Most recent position|Your current job",
    "currentCompany": "Current company|Current employer|Company|Employer|Company name|Organisation|Present employer|Where do you work now?|Name of current organization|Who do you work for currently?|Latest company",
    "yearsExperience": "Years of experience|Total experience|Total years of experience|How many years of experience do you have?|Total work experience (in years)|Overall experience|Experience (years)|How many years of work experience do you have in total?|Years of professional experience|How long have you been working professionally?|Total experience in years and months",
    "currentSalary": "Current salary|Current CTC|Present salary|Current annual CTC (LPA)|Current compensation|Current pay|What do you currently earn?|Your present CTC|Last drawn salary|What is your current package?",
    "expectedSalary": "Expected salary|Salary expectations|Expected CTC|Desired salary|Expected compensation|Desired pay|Salary requirement|What pay are you looking for?|Expected package|How much would you like to earn?|What salary do you want?|Target compensation|Expected annual CTC in lakhs|What are you hoping to be paid?|Rate expectations",
    "availableStartDate": "Available start date|Start date|Earliest start date|When can you start?|Date available|Joining date|How soon could you begin?|When could you join?|Date of joining|Availability date|Earliest date you can begin work|When are you free to start?",
    "noticePeriod": "Notice period|Notice period (days)|How long is your notice period?|Notice required|What notice do you need to give?|Are you serving a notice period? How long?|Current notice period|How much notice must you give your employer?",
    "workMode": "Work mode|Preferred work mode|Remote / Hybrid / On-site|Work arrangement preference|Do you prefer remote, hybrid or on-site?|Preferred working arrangement|Workplace type preference|What is your remote work preference?",
    "authorizedToWork": "Are you legally authorized to work in this country?|Work authorization|Right to work|Can you lawfully take up employment in this country?|Are you allowed to work here?|Do you have the right to work in India?|Do you have a valid work permit for this location?|Are you eligible to work in the country of employment?|Can you legally work in the location of this job?|Employment eligibility|Are you permitted to work in this country?",
    "requireSponsorship": "Do you require sponsorship?|Will you need visa sponsorship?|Do you need sponsorship to work here?|Visa sponsorship required?|Will the company need to sponsor your visa?|Sponsorship needed|Do you need an employer to sponsor your work visa?|Would we have to sponsor a work permit for you?|Do you currently need, or will you ever need, a sponsored visa?",
    "authorizedWithoutSponsorship": "Are you authorized to work without sponsorship?|Are you authorized to work in the US without sponsorship?|Can you work in this country without visa sponsorship?|Are you legally authorized to work without employer sponsorship now and in the future?|Do you have the right to work without requiring sponsorship?|Are you able to work here without the need for a sponsored visa?|Can you work for us without needing sponsorship?|Are you eligible to work in the UK without company sponsorship?|I am authorized to work and do not require sponsorship|Do you have unrestricted work authorization, with no sponsorship needed?|Will you be able to work in the United States without sponsorship now or in the future?|Can you legally work in Canada without us sponsoring you?",
    "willingToRelocate": "Are you willing to relocate?|Willing to relocate|Open to relocation?|Would you relocate for this role?|Relocation|Can you relocate?|Would you consider moving for this job?|Are you prepared to relocate?",
    "over18": "Are you over 18?|Are you 18 or older?|Are you at least 18?|Are you of legal working age (18+)?|I am 18 years of age or older|Do you confirm you are over the age of eighteen?",
    "pronouns": "Pronouns|Preferred pronouns|Your pronouns|What pronouns do you use?|How should we refer to you (pronouns)?",
    "gender": "Gender|Sex|What is your gender?|Gender identity|Please select your gender",
    "hispanic": "Are you Hispanic or Latino?|Hispanic / Latino|Hispanic or Latino ethnicity|Are you Hispanic/Latino?|Are you of Hispanic or Latino origin?|Do you identify as Hispanic or Latina?|HispanicEthnicity",
    "race": "Race|Ethnicity|Race / Ethnicity|Ethnic background|What is your race?|Ethnic origin|Please identify your race",
    "veteran": "Veteran status|Are you a veteran?|Protected veteran status|Have you served in the armed forces?|Military status",
    "disability": "Disability status|Do you have a disability?|Disability|Voluntary self-identification of disability|Do you consider yourself to have a disability?",
    "school": "School|University|College|Institution|School name|Name of university|College / University|Which university did you attend?|Institute name|Where did you study?|Last institution attended",
    "degree": "Degree|Highest qualification|Highest degree|Education level|Qualification|Level of education|What degree do you hold?|Highest education completed|Degree obtained|What is your highest qualification?",
    "fieldOfStudy": "Field of study|Major|Discipline|Course of study|Specialization|Branch|Subject studied|What did you major in?|What did you study?|Stream",
    "graduationDate": "Graduation date|Graduation year|Year of passing|Year of graduation|Expected graduation date|Year of completion|When did you graduate?|When will you graduate?|Passing year|Completion date of degree",
    "gpa": "GPA|CGPA|Grade point average|Percentage / CGPA|Overall GPA|Aggregate marks|What was your GPA?|Final grade",
    "skills": "Skills|Key skills|Technical skills|List your skills|Primary skills|Your top skills|What are your key skills?|Skill set|Technologies you know|Core competencies",
    "languages": "Languages|Languages known|Languages spoken|Which languages do you speak?|What languages can you speak?|Language proficiency|Spoken languages",
    "summary": "Summary|Professional summary|About you|Tell us about yourself|About me|Bio|Short bio|Introduce yourself|Profile summary|Describe yourself briefly|Tell us a bit about yourself|A few words about yourself|Career summary|Give us a short introduction to you",
    "coverLetter": "Cover letter|Cover letter text|Paste your cover letter|Your cover letter|Covering letter|Write a cover letter|Add a cover letter (optional)|Motivation letter",
    "howHeard": "How did you hear about us?|How did you find this job?|Source|Referral source|Where did you find this vacancy?|How did you come across this role?|How did you learn about this job opening?|Where did you see this position advertised?",
    "other": (
        "What is your experience with email marketing?|Which state-of-the-art tools have you used?|Have you run email campaigns?|"
        "Describe the state of your current project|What does a good phone screen look like to you?|How do you handle phone support queues?|"
        "Tell us about a mobile app you admire|What languages do you program in?|Favourite programming language|Coding language preference|"
        "How many years of Python experience do you have?|Years of experience with React|How many years have you worked with SQL?|Years of sales experience|"
        "Experience with AWS in years|How many years have you managed people?|Years of experience in marketing|Rate your Excel skills|"
        "Do you have a degree in Computer Science?|Do you have a bachelor's degree?|Is your degree from an accredited university?|Have you graduated high school?|"
        "Have you worked for this company before?|Have you previously applied here?|Name of your referrer|Referred by|Who referred you?|Referral name|Referral email address|"
        "Emergency contact name|Emergency contact phone|Reference name|Reference email|Reference phone number|Manager's name|Supervisor's name|Recruiter name|Reference company|"
        "Father's name|Mother's maiden name|Spouse name|Company's website you admire most|Name of your favourite product|Username|Choose a username|"
        "Do you live in California?|Are you located in the United States?|Do you live within commuting distance of the office?|Can you commute to London?|"
        "Can you work from the office three days a week?|Are you comfortable working remotely?|Have you worked in a remote team before?|Are you okay with a hybrid schedule?|"
        "Why do you want to work here?|Why are you interested in this role?|What motivates you?|Describe a challenge you overcame|Tell us about a project you are proud of|"
        "Tell us about a time you disagreed with a colleague|Tell us about a project that shows your skills|Tell us about your experience leading teams|"
        "Tell us about a mistake you learned from|What are your strengths?|What are your weaknesses?|Where do you see yourself in five years?|"
        "I agree to the terms and conditions|I consent to data processing|Privacy policy|Do you have a driver's licence?|Do you have a security clearance?|"
        "Do you have a criminal record?|Are you willing to undergo a background check?|Are you willing to travel?|Can you work night shifts?|Can you work weekends?|"
        "Does the salary range match your expectations?|Is the listed pay acceptable to you?|Are you comfortable with the salary for this role?|"
        "Country of birth|Which country's market do you know best?|Which cities have you sold into?|What time zone are you in?|State licence number|"
        "Is there anything else you want to tell us?|Additional information|Comments|Message to the hiring manager|Other|Please explain|If yes, give details|"
        "Do you need any adjustments for the interview?|Current visa type|Visa expiry date|Do you speak fluent German?|English level|Marital status|Sexual orientation|"
        "Are you transgender?|How old are you?|Age|Why are you leaving your current company?|What do you like about your current job?|Previous company|Previous employer|"
        "What gender balance did your last team have?|How do you address race conditions in your code?|What disability inclusion work have you led?|"
        "Describe your cover letter writing process|How did you hear customers' needs in your last role?|What is your github workflow like?|"
        "Have you managed a LinkedIn company page?|How would you grow our Twitter following?|What makes a great portfolio?|Highest deal value closed"
    ),
}


def rows():
    return [(text, key) for key, block in SEEDS.items() for text in block.split("|")]
